import emblem from '@/assets/emblem.svg'
import { HELM_PAINTING, hasHelmTwin, shownFace } from '@/domain/portraits'
import { usePortraitStore } from '@/state/portraitStore'
import { PAINTING_FILES } from './paintings'

interface MedallionProps {
  /** The dial's number: set means a fight is on, and the default portrait puts its helm on. */
  initiative: number | null
  /** At 0 hit points: the face goes grey. */
  down: boolean
  /** Alt text for the shield shown when the paintings are not built. */
  emblemAlt: string
  emblemClass: string
  className: string
  /** Makes the medallion a button that opens the painting on show. Without it, it is a picture only. */
  onOpen?: () => void
  label: string
}

/** The character's face in a gilt ring, or the shield emblem when there are no paintings. */
export function Medallion({ initiative, down, emblemAlt, emblemClass, className, onOpen, label }: MedallionProps): React.JSX.Element {
  const painting = usePortraitStore((s) => s.painting)
  const helm = usePortraitStore((s) => s.helm)
  if (!PAINTING_FILES) return <img className={emblemClass} src={emblem} alt={emblemAlt} draggable={false} />

  const helmed = shownFace({ painting, helm }, initiative) !== painting
  const faces = (
    <>
      <img className="medallion__face" src={PAINTING_FILES[painting].face} alt="" draggable={false} />
      {/* Kept in the page so putting the helm on and off is a crossfade, not a pop. */}
      {hasHelmTwin(painting) && (
        <img className="medallion__face medallion__face--helm" data-on={helmed || undefined} src={PAINTING_FILES[HELM_PAINTING].face} alt="" draggable={false} />
      )}
    </>
  )
  return onOpen ? (
    <button type="button" className={`medallion ${className}`} data-down={down || undefined} onClick={onOpen} aria-label={label} title={label}>
      {faces}
    </button>
  ) : (
    <span className={`medallion ${className}`} data-down={down || undefined} role="img" aria-label={label}>
      {faces}
    </span>
  )
}
