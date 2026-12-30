import { findKey } from '@/domain/findKeys'
import { OTHER_CONCENTRATION, TURN_STEPS } from '@shared/constants'
import { SLOT_TURN_LABEL, TURN_STEP_LABEL } from '@/domain/labels'
import { TURN_STEP_FLAG } from '@/domain/turn'
import { selectConcentration } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'
import { TURN_CHART_BUTTON_ID, TURN_CHART_ID } from './ids'
import { HourglassIcon, RuneRing } from './Ornaments'

const CONCENTRATION_SPELLS = catalog.spells.filter((s) => s.concentration).sort((a, b) => a.name.localeCompare(b.name))

/**
 * What you have used this turn, and the only place it is marked by hand. Rules (2024): one action, one bonus action, one
 * reaction, and one spell slot per turn. Nothing is hidden or blocked, because the table's ruling wins. Casting a spell or using a
 * feature marks its step by itself; the chart beside the stage reads the same state.
 */
export function TurnPanel(): React.JSX.Element {
  const concentration = usePlayStore(selectConcentration)
  const turn = usePlayStore((s) => s.play?.turn)
  const dropConcentration = usePlayStore((s) => s.dropConcentration)
  const markConcentration = usePlayStore((s) => s.markConcentration)
  const newTurn = usePlayStore((s) => s.newTurn)
  const toggleTurnStep = usePlayStore((s) => s.toggleTurnStep)
  const chartOpen = useUiStore((s) => s.chartOpen)
  const toggleChart = useUiStore((s) => s.toggleChart)
  const slotSpent = turn?.slotSpellCast ?? false
  const casts = turn?.castsSinceNewTurn ?? 0
  const onWhom = usePlayStore((s) => s.play?.timers.find((t) => t.spellId === s.play?.concentration)?.target)

  return (
    <section className="panel turn-panel" data-find={findKey.panel('turn')} aria-label="This turn">
      <h2 className="panel__title">
        <HourglassIcon />
        This turn
      </h2>
      <div className="turn-line" data-find={findKey.concentration()} data-active={concentration ? true : undefined}>
        {concentration ? (
          <>
            <span className="turn-line__concentrating">
              <RuneRing />
              <span>
                Concentrating on <strong>{catalog.nameOf(concentration)}</strong>
                {onWhom && <span className="turn-line__target"> on {onWhom}</span>}
              </span>
            </span>
            <button type="button" className="btn btn--action" onClick={dropConcentration}>
              Drop
            </button>
          </>
        ) : (
          <>
            <span className="muted">Not concentrating</span>
            {/* For what was not cast from a card (an item charge, a spell cast at the table). Picking one marks it at once. */}
            <select
              className="field field--select turn-line__mark"
              value=""
              aria-label="Mark what you are concentrating on"
              onChange={(e) => markConcentration(e.target.value)}
            >
              <option value="" disabled>
                Mark…
              </option>
              {CONCENTRATION_SPELLS.map((spell) => (
                <option key={spell.id} value={spell.id}>
                  {spell.name}
                </option>
              ))}
              <option value={OTHER_CONCENTRATION}>Something else</option>
            </select>
          </>
        )}
      </div>
      <div className="turn-steps" role="group" aria-label="Used this turn">
        {TURN_STEPS.map((step) => {
          const used = turn?.[TURN_STEP_FLAG[step]] ?? false
          const label = TURN_STEP_LABEL[step]
          return (
            <button
              key={step}
              type="button"
              className="turn-step"
              data-find={findKey.turnStep(step)}
              data-used={used || undefined}
              title={`${used ? label.on : label.off}. Press to mark it ${used ? 'ready' : 'used'}.`}
              onClick={() => toggleTurnStep(step)}
            >
              <span className="turn-step__name">{label.name}</span>
              <span className={used ? 'turn-step__state' : 'sr-only'}>{label.short[used ? 'on' : 'off']}</span>
            </button>
          )
        })}
      </div>
      <div className="turn-footer">
        {/* In the footer, so a cast does not move the step buttons out from under the pointer. */}
        {slotSpent ? (
          <span className="turn-footer__casts" data-spent title="One slotted spell per turn. Cantrips and free casts are still fine.">
            {SLOT_TURN_LABEL.spent}
          </span>
        ) : (
          <span className="muted turn-footer__casts" title="Casts since New turn">
            {casts} {casts === 1 ? 'cast' : 'casts'}
          </span>
        )}
        <button
          id={TURN_CHART_BUTTON_ID}
          type="button"
          className="btn turn-chart-toggle"
          aria-expanded={chartOpen}
          aria-controls={TURN_CHART_ID}
          onClick={toggleChart}
          title="Show the turn as a chart (T)"
        >
          Turn chart
        </button>
        <button type="button" className="btn btn--action" onClick={newTurn} title="Start your turn (N): clears the turn and readies your reaction">
          New turn
        </button>
      </div>
    </section>
  )
}
