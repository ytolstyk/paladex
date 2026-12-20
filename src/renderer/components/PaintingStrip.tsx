import { paintingOf } from '@/domain/portraits'
import { usePortraitStore } from '@/state/portraitStore'
import { useUiStore } from '@/state/uiStore'
import { PAINTING_FILES } from './paintings'

/** The chosen painting as a wide strip across a page; a press opens it whole. Nothing when the paintings are not built. */
export function PaintingStrip(): React.JSX.Element | null {
  const painting = usePortraitStore((s) => s.painting)
  const openViewer = useUiStore((s) => s.openViewer)
  if (!PAINTING_FILES) return null
  const { title, focusY } = paintingOf(painting)

  return (
    <button type="button" className="painting-strip" onClick={() => openViewer(painting)} aria-label={`View painting: ${title}`} title={title}>
      <img className="painting-strip__image" src={PAINTING_FILES[painting].full} style={{ objectPosition: `center ${focusY}%` }} alt="" draggable={false} />
    </button>
  )
}
