![JomSEJARAH: learn Malaysian history by living it. The gate of a 1950 New Village, with its watchtower and barbed-wire fence.](docs/cover.jpg)

# JomSEJARAH

**Learn Malaysian history by living it.** A 3D game, played in the browser, that turns a chapter of the SPM Sejarah textbook into a story you walk through.

You are a child at the edge of the jungle in 1948 Malaya. Over twelve years of story you tap rubber with your father, get moved by soldiers into a fenced New Village, meet Sir Harold Briggs, queue for a rice ration, race the curfew siren, and watch the gate finally open in 1960. Every fact the textbook asks you to remember arrives at the moment you live it.

<table>
  <tr>
    <td><img src="docs/screenshots/cutscene.jpg" alt="An in-game cut-scene introducing Sir Harold Briggs, Director of Operations, Malaya 1950"></td>
    <td><img src="docs/screenshots/ration-stamp.jpg" alt="A close-up of a family's ration card being stamped at the ration counter"></td>
    <td><img src="docs/screenshots/map-table.jpg" alt="Sir Harold Briggs standing behind a map of Malaya in the New Village"></td>
  </tr>
  <tr>
    <td align="center">Meet the people in the textbook</td>
    <td align="center">Do what families did</td>
    <td align="center">Explore a 1950 New Village</td>
  </tr>
</table>

Built for the **Education, Skills & Employment** track.

---

## Why we built it

Sejarah is a must-pass subject: without a pass, a student does not receive the SPM certificate. Students still fail it in the thousands.

- **5.0%** of SPM 2025 candidates failed Sejarah: one in every twenty. The figure comes from the Ministry of Education's results analysis report, as cited by [Sabah Media, 24 May 2026](https://sabahmedia.com/2026/05/24/spm-2025-mengapa-matematik-terus-menjadi-mimpi-ngeri-pelajar/).
- **94.29%** of SPM 2025 candidates qualified for the certificate, the Education Director-General said ([Bernama via The Borneo Post, 31 March 2026](https://www.theborneopost.com/2026/03/31/education-dg-spm-2025-sees-record-results-more-candidates-get-certificate/)). That leaves almost 6 in 100 who did not.

The subject is usually taught as names and dates to memorise from a thick textbook, about events that feel far away from a teenager's life today. We wanted students to remember the Emergency the way you remember something that happened to you.

## What you play

The first island covers **KSSM Sejarah Tingkatan 4, Bab 6**: the Emergency, the Briggs Plan and the New Villages.

| Year | What happens to you | What you learn |
|---|---|---|
| **1948** | You tap rubber with Papa. At night, strangers come out of the jungle asking for rice. | Min Yuen · Darurat 1948 |
| **1950** | Soldiers move your family onto a lorry and into a Kampung Baru. You meet Sir Harold Briggs, register at the police post and collect your ration. | Kampung Baru · Pendaftaran kebangsaan dan kad pengenalan |
| **1950** | Life behind the fence: searched at the gate, a race home before curfew, leaflets falling from a plane. | Perang saraf |
| **1955** | The whole village gathers around a radio for news of the Baling talks. | Rundingan Baling |
| **1960** | The gate opens. A child runs up and asks you five questions about what you lived through. | Darurat tamat |

Seven history cards, one for each topic, appear only after the action that teaches them, and stay in your journal to read again.

## Features

- **A real 3D world in the browser.** A third-person game with a rubber estate, a jungle and a fenced New Village with a police post, ration centre, school, shop and watchtowers. Nothing to install.
- **A story that follows the textbook.** 26 story steps from 1948 to 1960, with short dialogue and choices that have consequences.
- **In-engine cut-scenes.** Letterboxed camera shots with subtitles and a name caption introduce historical figures. Skippable.
- **A Characters archive.** Meeting a historical figure adds them to a collection with their portrait, role, the event they belong to and the year.
- **Cikgu AI.** A chat helper that answers history questions and gives hints when you are stuck (see below).
- **Three languages.** Bahasa Melayu, English and Simplified Chinese, switchable at any time. Malay historical terms are kept in every language.
- **Free roam.** A minimap, an objective tracker, XP, people to talk to, an optional side mission and a tailor's shop.
- **A check at the end.** Five questions asked by a child, with hints that point back to what you did in the game rather than giving the answer.
- **Touch controls.** Tap to walk, drag to look; the layout adapts to a phone screen.

## Cikgu AI

<img src="docs/screenshots/cikgu-ai.jpg" alt="The Cikgu AI panel open beside the game, answering the question: What was the Briggs Plan?" width="720">

Cikgu AI is a chat panel that slides in from the right. A student can ask "What was the Briggs Plan?" or "What should I do now?" in any of the three languages.

How it is kept honest:

- **Grounded in the game's own notes.** Every question is sent together with the text of the seven history cards and the figure profiles, and the model is told to treat them as its main source.
- **It says when it does not know.** For anything outside this chapter, or anything it is unsure of, it is told to say so and to suggest the textbook or the teacher.
- **It is labelled.** The panel always shows "AI can make mistakes. Check with your textbook or teacher."
- **The API key stays on the server.** The browser talks to our own `/api/ask` endpoint, which adds the key and calls Gemini. The key is never in the page.
- **The game does not depend on it.** The whole story plays without the AI; only the helper needs a connection to the server.

## Tech stack

| Layer | What we use |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| 3D | three.js with @react-three/fiber |
| State | zustand; progress is saved in the browser's local storage |
| Backend | One serverless function (`api/ask.ts`) on Vercel |
| AI in the game | Google Gemini API (`gemini-3.5-flash-lite` by default) |
| AI in the making | Claude for the code, Hi3D for the rigged 3D characters |
| Art | Characters and props built in code; photographed CC0 textures from Poly Haven |

There are no accounts and no database yet. The site is static files plus the one function.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.19 or newer (on the 22 line, 22.12 or newer).

```bash
git clone https://github.com/qianyi-11/3D-Sejarah-Game.git
cd 3D-Sejarah-Game
npm install
npm run dev
```

Then open http://localhost:5173.

To turn on Cikgu AI, copy `.env.example` to `.env` and put a Gemini API key in it (you can create one in Google AI Studio):

```
GEMINI_API_KEY=your-key-here
```

The `.env` file is ignored by Git, so the key is never committed. Without a key the game still runs; the helper simply says the key is missing.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game with live reload |
| `npm run build` | Type-checks, then builds the site into `dist/` |
| `npm run preview` | Serves the built site locally |

**Shortcut for demos:** open `http://localhost:5173/?demo=briggs` to start a fresh run at the gate of the New Village, about a minute's play from the Sir Harold Briggs scene.

## Controls

| Action | Keyboard and mouse | Phone |
|---|---|---|
| Move | `W` `A` `S` `D` or arrow keys | Tap the ground |
| Look around | Drag | Drag |
| Talk, pick up, use | `E` | Tap the button or the person |
| Jump | `Space` | |
| Sprint (curfew scene) | Hold `Shift` | |
| Skip a cut-scene | `Space` or `Esc` | Tap Skip |
| Open the Characters archive | `C` | Tap the button |
| Choose an answer | `1` `2` `3` | Tap |

## Deploying

The project deploys to [Vercel](https://vercel.com) without extra configuration: import the repository, keep the Vite preset, and add `GEMINI_API_KEY` under the project's Environment Variables before deploying. Files in `api/` become serverless functions automatically. If you add the key after a deployment, redeploy for it to take effect.

## Project structure

```
api/ask.ts          The serverless function behind Cikgu AI
server/ask.ts       Runs that same function under `npm run dev`
public/
  models/           Rigged 3D characters (.glb)
  portraits/        Portraits for the Characters archive
  textures/         Photographed ground, wood, thatch and metal textures
src/
  game/
    story.ts        The story: what can be done at each step, and what follows
    cinematics.ts   Cut-scenes as lists of camera shots, subtitles and captions
    figures.ts      The historical figures in the archive
    layout.ts       Where everything stands on the island, and what blocks the way
    models.tsx      People and props built from simple shapes
    rigged.tsx      Characters loaded from 3D model files
    village.tsx     The New Village and its buildings
    Environment.tsx Sky, terrain, grass and forest
  state/store.ts    Game state, the story's steps and saving
  ui/               HUD, dialogue, journal, cut-scene overlay, Cikgu AI panel
  i18n/             All text, in ms.json, en.json and zh.json
```

## Where it stands

This is a working prototype, built for a hackathon. To be clear about what it is and is not:

- **One island is playable.** The Japanese Occupation and Road to Merdeka islands appear on the map but are locked.
- **Not yet tried with students.** The full story runs from start to finish and has been checked by automated playthroughs, but it has not been tested in a classroom.
- **Not yet checked by a history teacher.** The facts follow the KSSM textbook, but a teacher's review is still to come.
- **Dialogue is dramatised.** The lines spoken by historical figures were written for the game and are not recorded statements; the game says so on screen.
- **The 3D figures are not likenesses.** They are general impressions, and the archive says so.
- **The portrait of Sir Harold Briggs still needs its source and rights line** confirmed before wider release.
- **Not yet tested on real phones.** Touch controls and the phone layout exist, but have only been tried in a browser's phone view.
- **Progress stays on one device.** There are no accounts, so a save does not follow a student to another computer.
- **AI answers are generated.** They are grounded in our notes and labelled, but they can still be wrong.

## What comes next

- More islands for other chapters of the syllabus
- A teacher dashboard to see a class's progress and quiz results
- Accounts, so progress follows the student across devices
- A pilot with Form 4 classes, and a review by Sejarah teachers
- Voice acting for the cut-scenes

## Credits

- History content based on the **KSSM Sejarah Tingkatan 4** textbook, Bab 6.
- Textures from [Poly Haven](https://polyhaven.com) (CC0).
- 3D character models generated with Hi3D.
- Code written with Claude; in-game answers by Google Gemini.
