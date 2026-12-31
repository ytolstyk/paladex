import { useState } from 'react'
import type { HealingItem } from '@shared/constants'
import { parseDice } from '@/domain/diceEntry'
import { consumeItem, healingFormula, itemHealing, itemTurnAction, itemUseBlock, spendsStock, type ItemUser } from '@/domain/healingItems'
import { turnWarnings, warningText } from '@/domain/turn'
import { usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'
import { DiceFields } from './DiceFields'
import { Modal } from './Modal'

export function UseItemDialog(): React.JSX.Element | null {
  const id = useUiStore((s) => s.usingItem)
  const item = usePlayStore((s) => s.play?.healingItems.find((i) => i.id === id))
  return item ? <UseItem key={item.id} item={item} /> : null
}

const WHO: Record<ItemUser, string> = { self: 'I use it on myself', given: 'Someone uses it on me', ally: 'I use it on someone else' }

function UseItem({ item }: { item: HealingItem }): React.JSX.Element | null {
  const play = usePlayStore((s) => s.play)
  const consume = usePlayStore((s) => s.consumeItem)
  const close = useUiStore((s) => s.closeUseItem)
  // At 0 hit points you cannot drink it yourself.
  const [by, setBy] = useState<ItemUser>(() => (usePlayStore.getState().play?.vitals.hp === 0 ? 'given' : 'self'))
  const [mine, setMine] = useState(item.count > 0)
  const [texts, setTexts] = useState<string[]>([])

  if (!play) return null
  const faces = parseDice(texts, item.dice, item.sides)
  // An ally can roll their own, so nothing entered is fine for them; a half-entered roll is not.
  const none = texts.every((text) => text.trim() === '')
  const sent = faces ?? (by === 'ally' && none ? [] : null)
  const fromStock = spendsStock(by, mine && item.count > 0)
  const blocked = itemUseBlock(play, item, by, fromStock)
  const action = itemTurnAction(item, by)
  const warnings = action ? warningText(turnWarnings(play.turn, action)) : ''
  const preview = sent && by !== 'ally' ? consumeItem(play, { id: item.id, by, faces: sent, fromStock }, 0) : null

  const use = (): void => {
    if (sent && consume({ id: item.id, by, faces: sent, fromStock })) close()
  }

  return (
    <Modal title={`Use ${item.name}`} onClose={close}>
      <p>
        Restores {healingFormula(item)} hit points. {item.count} carried.
      </p>
      <fieldset className="use-item__who">
        <legend>Who</legend>
        {(Object.keys(WHO) as ItemUser[]).map((user) => (
          <label key={user} className="sheet-dialog__check">
            <input type="radio" name="item-user" checked={by === user} onChange={() => setBy(user)} />
            {WHO[user]}
          </label>
        ))}
        {by === 'given' && (
          <label className="sheet-dialog__check">
            <input type="checkbox" checked={mine && item.count > 0} disabled={item.count === 0} onChange={(e) => setMine(e.target.checked)} />
            Take it from my stock
          </label>
        )}
      </fieldset>
      {item.dice > 0 && <DiceFields label={item.name} count={item.dice} sides={item.sides} texts={texts} onChange={setTexts} />}
      <p className="sheet-dialog__total" aria-live="polite">
        {faces ? (
          <>
            Heals <strong>{itemHealing(item, faces)}</strong>
            {preview && `: hit points ${play.vitals.hp} → ${preview.state.vitals.hp} of ${preview.state.vitals.hpMax}`}
          </>
        ) : (
          'Roll or enter the dice'
        )}
      </p>
      {warnings && <p className="sheet-dialog__warn">{warnings}</p>}
      {blocked && <p className="sheet-dialog__warn">{blocked}</p>}
      <button type="button" className="btn btn--action" disabled={!sent || blocked !== null} onClick={use}>
        Use it
      </button>
    </Modal>
  )
}
