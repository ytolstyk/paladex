/**
 * The paintings of the character, and which one is showing where. A view preference like the theme: never in the play state.
 * The image files are in `assets/portraits/` (names from `paintingFileNames`), built by `npm run portraits`.
 * Loaded by that script too (tsx, no Vite aliases), so keep this file free of imports.
 */
/** `focusY` is the `object-position` height (percent) that keeps the face in a wide, short crop of the painting. */
export const PAINTINGS = [
  { id: 'wings11', title: 'The Darkwood Walk', focusY: 18 },
  { id: 'wings9', title: "Zilchus's Champion", focusY: 18 },
  { id: 'wings1', title: 'Stormwings', focusY: 27 },
  { id: 'wings2', title: 'Golden Wings', focusY: 27 },
  { id: 'wings3', title: 'Moonlit Charge', focusY: 29 },
  { id: 'wings4', title: 'Above the Citadel', focusY: 15 },
  { id: 'wings5', title: 'The Ambush', focusY: 15 },
  { id: 'wings6', title: 'The Blue Blade', focusY: 21 },
  { id: 'wings7', title: 'The Ember Axe', focusY: 16 },
  { id: 'wings8', title: 'The Sunburst', focusY: 9 },
  { id: 'wings10', title: 'Silver in the Mist', focusY: 35 }
] as const

export type PaintingId = (typeof PAINTINGS)[number]['id']

export const DEFAULT_PAINTING: PaintingId = 'wings11'
/** The same scene as the default painting with the helmet on, so it can stand in for it during a fight. */
export const HELM_PAINTING: PaintingId = 'wings9'

export interface PortraitPrefs {
  painting: PaintingId
  /** Wear the helm (show `HELM_PAINTING`'s face) while initiative is set. Only the default portrait has a helmed twin. */
  helm: boolean
}

export const DEFAULT_PORTRAIT_PREFS: PortraitPrefs = { painting: DEFAULT_PAINTING, helm: true }

/** Far more than the two fields stored; anything longer is not ours. */
const MAX_STORED_CHARS = 200

export function isPaintingId(value: unknown): value is PaintingId {
  return PAINTINGS.some((p) => p.id === value)
}

export function paintingOf(id: PaintingId): (typeof PAINTINGS)[number] {
  return PAINTINGS.find((p) => p.id === id) ?? PAINTINGS[0]
}

/** The painting `step` places along the gallery from `id`, wrapping at both ends. */
export function neighborPainting(id: PaintingId, step: 1 | -1): PaintingId {
  const at = PAINTINGS.findIndex((p) => p.id === id)
  const next = PAINTINGS[(at + step + PAINTINGS.length) % PAINTINGS.length]
  return next?.id ?? DEFAULT_PAINTING
}

/** Reads what was stored, field by field: anything unreadable gives that field's default rather than an error. */
export function parsePortraitPrefs(raw: string | null): PortraitPrefs {
  if (!raw || raw.length > MAX_STORED_CHARS) return DEFAULT_PORTRAIT_PREFS
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_PORTRAIT_PREFS
    // Both fields are checked below, so the shape claimed here is never trusted.
    const { painting, helm } = parsed as { painting?: unknown; helm?: unknown }
    return {
      painting: isPaintingId(painting) ? painting : DEFAULT_PORTRAIT_PREFS.painting,
      helm: typeof helm === 'boolean' ? helm : DEFAULT_PORTRAIT_PREFS.helm
    }
  } catch {
    return DEFAULT_PORTRAIT_PREFS
  }
}

/** Only the default painting is drawn a second time with the helm on. */
export function hasHelmTwin(id: PaintingId): boolean {
  return id === DEFAULT_PAINTING
}

/** The file names of one painting in `assets/portraits/`, shared by the script that writes them and the code that loads them. */
export function paintingFileNames(id: PaintingId): { full: string; face: string; thumb: string } {
  return { full: `${id}.jpg`, face: `${id}-face.jpg`, thumb: `${id}-thumb.jpg` }
}

/** Whose face the medallion shows: the chosen painting, or its helmed twin while initiative is set. */
export function shownFace(prefs: PortraitPrefs, initiative: number | null): PaintingId {
  return prefs.helm && hasHelmTwin(prefs.painting) && initiative !== null ? HELM_PAINTING : prefs.painting
}
