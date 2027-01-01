import { Fragment, useRef } from 'react'
import type { TextTable } from '@/domain/describe'
import { describeDetail, detailEntry } from '@/domain/detail'
import { useDismiss } from '@/hooks/useDismiss'
import { useModifiers } from '@/hooks/useModifiers'
import { useScoredCharacter } from '@/hooks/useScoredCharacter'
import { catalog } from '@/state/session'
import { useUiStore } from '@/state/uiStore'
import { opensDetail } from './detailTrigger'

/** Side panel with everything known about one spell, feature or weapon. Plain text only: nothing from the sheet is rendered as markup. */
export function DetailDrawer(): React.JSX.Element | null {
  const detailId = useUiStore((s) => s.detailId)
  const closeDetail = useUiStore((s) => s.closeDetail)
  const drawer = useRef<HTMLElement>(null)
  const character = useScoredCharacter()
  const mods = useModifiers()

  // A press outside the drawer or Escape closes it. A press on a card's body is left to the card, which opens or switches the drawer.
  useDismiss(detailId !== null, drawer, closeDetail, opensDetail)

  const entry = detailId ? detailEntry(catalog, detailId) : null
  if (!entry) return null
  const { title, kind, summary, facts, blocks } = describeDetail(entry, catalog, character, mods)

  return (
    <aside ref={drawer} className="drawer" aria-label={`${title} details`}>
      <header className="drawer__head">
        <div>
          <h2 className="drawer__title">{title}</h2>
          <p className="drawer__kind">{kind}</p>
        </div>
        <button type="button" className="btn btn--quiet" onClick={closeDetail} aria-label="Close details">
          Close
        </button>
      </header>

      <dl className="facts">
        {facts.map((fact) => (
          // dt and dd stay direct children of the dl: it is a two-column grid.
          <Fragment key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.text}</dd>
          </Fragment>
        ))}
      </dl>

      {summary && <p className="drawer__summary">{summary}</p>}

      <div className="drawer__text">
        {blocks.length > 0 ? (
          blocks.map((block, i) =>
            block.table ? (
              <DetailTable key={i} table={block.table} />
            ) : (
              <p key={i}>
                {block.lead && <strong>{block.lead}. </strong>}
                {block.text}
              </p>
            )
          )
        ) : (
          <p className="muted">Full text isn't stored for this one. Read it on D&amp;D Beyond.</p>
        )}
      </div>
    </aside>
  )
}

function DetailTable({ table }: { table: TextTable }): React.JSX.Element {
  return (
    <table className="drawer__table">
      <thead>
        <tr>
          {/* A blank corner is not a header: a screen reader would announce an unnamed column. */}
          {table.head.map((cell, i) => (cell ? <th key={i} scope="col">{cell}</th> : <td key={i} />))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
