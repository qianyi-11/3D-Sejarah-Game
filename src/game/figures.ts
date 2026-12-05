/* The historical figures in the Characters archive.

   Each figure's words are in the i18n files under `fig.<id>.role`, `fig.<id>.event` and
   `fig.<id>.text`, and their name under `name.<id>`. The ids are listed in the store's ALL_FIGURES.

   PORTRAITS. Only an authentic, verified historical photograph may be used, never a drawn or
   AI-generated likeness. Until one is supplied the archive shows a clearly labelled placeholder.
   To add one: put the image in `public/portraits/`, then set `portrait` to its path (for example
   'portraits/briggs.jpg') and `credit` to the source and rights line that must be shown with it. */

export interface FigureDef {
  id: string
  year: string
  /** Path under `public/` of a verified historical portrait; null until one is supplied. */
  portrait: string | null
  /** Where the portrait comes from and who holds the rights. Shown beneath it. */
  credit: string | null
}

export const FIGURES: FigureDef[] = [
  // Portrait supplied by the project owner on 2026-12-06. Its source and rights line are still to
  // be confirmed: fill in `credit` before the game is published.
  { id: 'briggs', year: '1950', portrait: 'portraits/briggs.jpg', credit: null },
]
