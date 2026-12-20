import { PAINTINGS, paintingFileNames, type PaintingId } from '@/domain/portraits'

/**
 * The URLs of the painting files. The folder is git-ignored (`npm run portraits` builds it), so a checkout may have none:
 * then this is null and the app keeps the shield emblem and leaves out everything that shows a painting.
 */
export interface PaintingFiles {
  full: string
  face: string
  thumb: string
}

const urls = import.meta.glob<string>('../assets/portraits/*.jpg', { eager: true, import: 'default' })

function collect(): Record<PaintingId, PaintingFiles> | null {
  const files = {} as Record<PaintingId, PaintingFiles>
  for (const { id } of PAINTINGS) {
    const names = paintingFileNames(id)
    const url = (name: string): string | undefined => urls[`../assets/portraits/${name}`]
    const [full, face, thumb] = [url(names.full), url(names.face), url(names.thumb)]
    // All or nothing: a half-built set would show broken images.
    if (!full || !face || !thumb) return null
    files[id] = { full, face, thumb }
  }
  return files
}

export const PAINTING_FILES = collect()
