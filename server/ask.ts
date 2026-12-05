import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadEnv, type Plugin } from 'vite'
import handler from '../api/ask'

/* Runs the AI helper's server function (api/ask.ts) on your own computer.

   On Vercel that file is a serverless function. Here, this small Vite plugin serves the same code
   at /api/ask while the game runs under `npm run dev` or `npm run preview`, and hands it the key
   from the .env file. The function itself is not duplicated: what is tested here is what is published. */

/** Collects a request body, giving up beyond `limit` bytes. */
function body(req: IncomingMessage, limit = 60_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('too large'))
        req.destroy()
      } else chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

export function aiHelper(): Plugin {
  let mode = 'development'
  let root = process.cwd()

  const route = async (req: IncomingMessage, res: ServerResponse) => {
    try {
      // the .env file is read on every question, so a key pasted in while the server runs is picked up at once
      const env = loadEnv(mode, root, '')
      process.env.GEMINI_API_KEY = env.GEMINI_API_KEY ?? ''
      process.env.GEMINI_MODEL = env.GEMINI_MODEL ?? ''

      const headers = new Headers()
      for (const [name, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(name, value)
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
      const answer = await handler.fetch(
        new Request(`http://${req.headers.host ?? 'localhost'}/api/ask`, { method: req.method, headers, body: hasBody ? await body(req) : undefined }),
      )
      res.statusCode = answer.status
      answer.headers.forEach((value, name) => res.setHeader(name, value))
      res.end(await answer.text())
    } catch {
      res.statusCode = 400
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'bad' }))
    }
  }

  return {
    name: 'ai-helper',
    configResolved(config) {
      mode = config.mode
      root = config.root
    },
    configureServer(server) {
      server.middlewares.use('/api/ask', (req, res) => void route(req, res))
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/ask', (req, res) => void route(req, res))
    },
  }
}
