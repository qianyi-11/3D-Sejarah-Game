/* The server side of the in-game AI helper: answers POST /api/ask.

   The browser never sees the Gemini API key. It posts the conversation here; this adds the key
   (from the GEMINI_API_KEY environment variable) and passes the question on to Gemini.

   This one file runs in both places:
   - on Vercel, as a serverless function (every file in the root api/ folder becomes one), with the
     key set under the project's Environment Variables;
   - on your own computer, through the small adapter in server/ask.ts, with the key in .env.

   It is written with web-standard Request / Response only and imports nothing, so it needs no
   packages. It replies with { text }, or { error } naming what went wrong: "nokey" (no key set),
   "badkey" (Gemini rejected the key), "busy" (too many questions), "blocked" (Gemini declined),
   "bad" (malformed request) or "failed" (anything else). */

export const config = { runtime: 'nodejs', maxDuration: 30 }

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'
const DEFAULT_MODEL = 'gemini-3.5-flash-lite'

const LANGUAGE: Record<string, string> = {
  ms: 'Bahasa Melayu',
  en: 'English',
  zh: 'Simplified Chinese (简体中文)',
}

/** What the browser sends. `messages` is the conversation so far, oldest first, ending with the new question. */
interface Ask {
  lang?: string
  /** The history the game teaches, in the player's language: the helper's reference notes. */
  knowledge?: string
  /** What the player is doing in the game at the moment, if anything. */
  where?: string
  messages?: { role?: string; text?: string }[]
}

const env = (name: string): string =>
  ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name] ?? '').trim()

const reply = (status: number, body: { text: string } | { error: string }) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })

function instructions(lang: string, knowledge: string, where: string) {
  const lines = [
    'You are "Cikgu AI", a friendly history helper inside a 3D game for Malaysian Form 4 students.',
    'The game teaches KSSM Sejarah Tingkatan 4, Bab 6: the Emergency (Darurat) of 1948–1960, the Briggs Plan (Rancangan Briggs) and the New Villages (Kampung Baru).',
    `Answer in ${LANGUAGE[lang] ?? LANGUAGE.ms}.`,
    'Keep every answer short: about 80 words at most, in plain sentences. No markdown, no headings, no bullet points unless the student asks for a list.',
    'Keep Malay historical terms as they are (Darurat, Rancangan Briggs, Kampung Baru, perang saraf, Min Yuen).',
    'The reference notes below are what the game itself teaches: treat them as your main source and stay consistent with them.',
    'If a question is outside this chapter of history or outside the game, or you are not sure of a fact, say so plainly and suggest checking the textbook or asking the teacher. Never invent dates, names or numbers.',
    'The student is a schoolchild: be kind and encouraging, and never write anything unsuitable for a classroom.',
  ]
  if (where) lines.push(`What the student is doing in the game right now: ${where}`)
  lines.push('', 'REFERENCE NOTES', knowledge)
  return lines.join('\n')
}

/* A published site can be called by anyone, and every answer is paid for with the project's key.
   Two modest brakes: questions must come from the game's own pages, and one address may ask only so
   often. (The count lives in this server instance's memory, so it is a brake, not a guarantee: set a
   spending limit on the key itself as well.) */
const WINDOW_MS = 5 * 60_000
const PER_WINDOW = 30
const asked = new Map<string, number[]>()

function tooMany(who: string): boolean {
  const now = Date.now()
  const recent = (asked.get(who) ?? []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  asked.set(who, recent)
  if (asked.size > 5000) asked.clear()
  return recent.length > PER_WINDOW
}

function fromElsewhere(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host !== (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host)
  } catch {
    return true
  }
}

async function answer(request: Request): Promise<Response> {
  if (request.method !== 'POST') return reply(405, { error: 'bad' })
  if (fromElsewhere(request)) return reply(403, { error: 'bad' })

  let ask: Ask
  try {
    const raw = await request.text()
    if (raw.length > 40_000) return reply(413, { error: 'bad' })
    ask = JSON.parse(raw) as Ask
  } catch {
    return reply(400, { error: 'bad' })
  }
  const turns = (Array.isArray(ask?.messages) ? ask.messages : [])
    .filter((m) => (m?.role === 'user' || m?.role === 'model') && typeof m.text === 'string' && m.text.trim())
    .slice(-16)
    .map((m) => ({ role: m.role as string, parts: [{ text: (m.text as string).slice(0, 1500) }] }))
  // Gemini expects the conversation to open with the user and to end with the question being asked
  while (turns.length && turns[0].role !== 'user') turns.shift()
  if (!turns.length || turns[turns.length - 1].role !== 'user') return reply(400, { error: 'bad' })

  const key = env('GEMINI_API_KEY')
  if (!key) return reply(503, { error: 'nokey' })
  const who = (request.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim()
  if (tooMany(who)) return reply(429, { error: 'busy' })

  const model = env('GEMINI_MODEL') || DEFAULT_MODEL
  const lang = typeof ask.lang === 'string' ? ask.lang : 'ms'
  const knowledge = typeof ask.knowledge === 'string' ? ask.knowledge.slice(0, 8000) : ''
  const where = typeof ask.where === 'string' ? ask.where.slice(0, 300) : ''

  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 25_000)
  try {
    const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: abort.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions(lang, knowledge, where) }] },
        contents: turns,
        // room for the model's own thinking as well as a short answer
        generationConfig: { maxOutputTokens: 2048 },
      }),
    })
    const data = (await res.json().catch(() => ({}))) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
      promptFeedback?: { blockReason?: string }
      error?: { message?: string; status?: string }
    }
    if (!res.ok) {
      const why = `${data.error?.status ?? ''} ${data.error?.message ?? ''}`
      console.warn(`[ai-helper] Gemini answered ${res.status}: ${why.trim().slice(0, 300)}`)
      if (res.status === 429) return reply(429, { error: 'busy' })
      if (res.status === 401 || res.status === 403 || /API key|API_KEY/i.test(why)) return reply(502, { error: 'badkey' })
      return reply(502, { error: 'failed' })
    }
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim()
    if (!text) {
      console.warn(`[ai-helper] no text came back (${data.promptFeedback?.blockReason ?? data.candidates?.[0]?.finishReason ?? 'unknown reason'})`)
      return reply(502, { error: data.promptFeedback?.blockReason ? 'blocked' : 'failed' })
    }
    return reply(200, { text })
  } catch (err) {
    console.warn('[ai-helper] could not reach Gemini:', err instanceof Error ? err.message : err)
    return reply(502, { error: 'failed' })
  } finally {
    clearTimeout(timer)
  }
}

export default {
  fetch: answer,
}
