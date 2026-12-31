import { useState } from 'react'
import {
  HEALING_DIE_SIDES,
  ITEM_ACTIONS,
  ITEM_BONUS_MAX,
  ITEM_COUNT_MAX,
  ITEM_DICE_MAX,
  ITEM_NAME_MAX,
  MAX_HEALING_ITEMS,
  type HealingDieSides,
  type HealingItem,
  type HealingItemSpec,
  type ItemAction
} from '@shared/constants'
import { findKey } from '@/domain/findKeys'
import { CAST_LABEL } from '@/domain/labels'
import { healingFormula, isValidSpec, POTION_PRESETS } from '@/domain/healingItems'
import { usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'

const ACTION_LABEL: Record<ItemAction, string> = { bonus: CAST_LABEL.bonus, action: CAST_LABEL.action, none: 'No action' }
const BLANK: HealingItemSpec = { name: '', dice: 1, sides: 4, bonus: 0, action: 'bonus' }

/** Add an item (with how many) or change one (the count is changed by its steps, not here). */
function ItemForm({ item, onDone }: { item: HealingItem | null; onDone(): void }): React.JSX.Element {
  const addItem = usePlayStore((s) => s.addItem)
  const editItem = usePlayStore((s) => s.editItem)
  // Only what an edit may change: an item's id and count stay out of the history step.
  const [spec, setSpec] = useState<HealingItemSpec>(() => {
    const { name, dice, sides, bonus, action } = item ?? POTION_PRESETS[0]!
    return { name, dice, sides, bonus, action }
  })
  const [count, setCount] = useState('1')
  const set = (patch: Partial<HealingItemSpec>): void => setSpec((old) => ({ ...old, ...patch }))
  const typed = Number(count)
  const valid = isValidSpec(spec) && (item !== null || (Number.isInteger(typed) && typed >= 0 && typed <= ITEM_COUNT_MAX))
  const number = (text: string): number => (text === '' ? 0 : Number(text))

  return (
    <form
      className="item-form"
      aria-label={item ? `Change ${item.name}` : 'Add a healing item'}
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        if (item) editItem(item.id, spec)
        else addItem({ ...spec, count: typed })
        onDone()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        onDone()
      }}
    >
      {!item && (
        <label>
          Start from
          <select className="field" defaultValue={POTION_PRESETS[0]!.name} onChange={(e) => setSpec(POTION_PRESETS.find((p) => p.name === e.target.value) ?? BLANK)}>
            {POTION_PRESETS.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
            <option value="">Custom item</option>
          </select>
        </label>
      )}
      <label>
        Name
        <input className="field" maxLength={ITEM_NAME_MAX} autoComplete="off" autoFocus value={spec.name} placeholder="Troll ointment" onChange={(e) => set({ name: e.target.value })} />
      </label>
      <div className="item-form__row">
        <label>
          Dice
          <input className="field" type="number" min={0} max={ITEM_DICE_MAX} value={spec.dice} onChange={(e) => set({ dice: number(e.target.value) })} />
        </label>
        <label>
          Die
          <select className="field" value={spec.sides} onChange={(e) => set({ sides: Number(e.target.value) as HealingDieSides })}>
            {HEALING_DIE_SIDES.map((sides) => (
              <option key={sides} value={sides}>
                d{sides}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bonus
          <input className="field" type="number" min={0} max={ITEM_BONUS_MAX} value={spec.bonus} onChange={(e) => set({ bonus: number(e.target.value) })} />
        </label>
      </div>
      <div className="item-form__row">
        <label>
          Costs
          <select className="field" value={spec.action} onChange={(e) => set({ action: e.target.value as ItemAction })}>
            {ITEM_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {ACTION_LABEL[action]}
              </option>
            ))}
          </select>
        </label>
        {!item && (
          <label>
            How many
            <input className="field" type="number" min={0} max={ITEM_COUNT_MAX} value={count} onChange={(e) => setCount(e.target.value)} />
          </label>
        )}
      </div>
      <div className="item-form__row">
        <button type="submit" className="btn btn--action" disabled={!valid}>
          {item ? 'Save' : 'Add'} ({healingFormula(spec)})
        </button>
        <button type="button" className="btn btn--quiet" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function ItemRow({ item, onEdit }: { item: HealingItem; onEdit(): void }): React.JSX.Element {
  const adjust = usePlayStore((s) => s.adjustItemCount)
  const remove = usePlayStore((s) => s.removeItem)
  const use = useUiStore((s) => s.openUseItem)
  const [confirming, setConfirming] = useState(false)

  return (
    <li className="item" data-empty={item.count === 0 || undefined}>
      <div className="item__head">
        <span className="item__name">{item.name}</span>
        <span className="item__dice">{healingFormula(item)}</span>
      </div>
      <div className="item__actions">
        <button type="button" className="step" aria-label={`One less ${item.name}`} disabled={item.count === 0} onClick={() => adjust(item.id, -1)}>
          −
        </button>
        <span className="item__count" aria-label={`${item.count} carried`}>
          {item.count}
        </span>
        <button type="button" className="step" aria-label={`One more ${item.name}`} disabled={item.count >= ITEM_COUNT_MAX} onClick={() => adjust(item.id, 1)}>
          +
        </button>
        {/* Open even at none left: someone else's potion can still be poured into you. */}
        <button type="button" className="btn btn--action" onClick={() => use(item.id)}>
          Use
        </button>
        <button type="button" className="btn btn--quiet" onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="btn btn--quiet" onClick={() => (confirming ? remove(item.id) : setConfirming(true))} onBlur={() => setConfirming(false)}>
          {confirming ? 'Sure?' : 'Remove'}
        </button>
      </div>
    </li>
  )
}

/** Potions and other healing things carried. */
export function ItemsPanel(): React.JSX.Element {
  const items = usePlayStore((s) => s.play?.healingItems)
  // An item's id while it is being changed, 'new' while one is being added.
  const [editing, setEditing] = useState<string | null>(null)
  const edited = items?.find((item) => item.id === editing) ?? null

  return (
    <section className="panel" aria-label="Potions and healing items" data-find={findKey.panel('items')}>
      <h2 className="panel__title">Potions &amp; items</h2>
      {items && items.length > 0 && (
        <ul className="items">
          {items.map((item) => (
            <ItemRow key={item.id} item={item} onEdit={() => setEditing(item.id)} />
          ))}
        </ul>
      )}
      {editing === 'new' || edited ? (
        <ItemForm key={editing} item={edited} onDone={() => setEditing(null)} />
      ) : (
        <button type="button" className="btn" disabled={(items?.length ?? 0) >= MAX_HEALING_ITEMS} onClick={() => setEditing('new')}>
          Add potion or item
        </button>
      )}
    </section>
  )
}
