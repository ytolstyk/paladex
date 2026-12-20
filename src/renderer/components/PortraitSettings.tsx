import { DEFAULT_PAINTING, PAINTINGS, hasHelmTwin, paintingOf } from '@/domain/portraits'
import { usePortraitStore } from '@/state/portraitStore'
import { useUiStore } from '@/state/uiStore'
import { Flourish } from './Ornaments'
import { PAINTING_FILES } from './paintings'

/** The portrait gallery and the helm rule. Draws nothing, not even its rule, when the paintings are not built. */
export function PortraitSettings(): React.JSX.Element | null {
  const painting = usePortraitStore((s) => s.painting)
  const helm = usePortraitStore((s) => s.helm)
  const setPainting = usePortraitStore((s) => s.setPainting)
  const setHelm = usePortraitStore((s) => s.setHelm)
  const openViewer = useUiStore((s) => s.openViewer)
  const files = PAINTING_FILES
  if (!files) return null
  const hasHelm = hasHelmTwin(painting)

  return (
    <>
      <fieldset className="theme-picker">
        <legend className="settings__heading">Portrait</legend>
        <div className="portrait-grid">
          {PAINTINGS.map((p) => (
            <label key={p.id} className="theme-option">
              <input
                type="radio"
                name="portrait"
                className="theme-option__input"
                value={p.id}
                checked={painting === p.id}
                onChange={() => setPainting(p.id)}
              />
              <img className="portrait-grid__thumb" src={files[p.id].thumb} alt="" loading="lazy" draggable={false} />
              <span className="theme-option__name">{p.title}</span>
            </label>
          ))}
        </div>
        <div className="portrait-actions">
          <button type="button" className="btn" onClick={() => openViewer(painting)}>
            View {paintingOf(painting).title}
          </button>
          <label className="portrait-helm">
            <input type="checkbox" checked={helm} disabled={!hasHelm} onChange={(e) => setHelm(e.target.checked)} />
            <span>Helm on while initiative is set (clear the dial to take it off)</span>
          </label>
          {!hasHelm && <span className="muted">Only {paintingOf(DEFAULT_PAINTING).title} has a helmed twin.</span>}
        </div>
      </fieldset>
      <Flourish />
    </>
  )
}
