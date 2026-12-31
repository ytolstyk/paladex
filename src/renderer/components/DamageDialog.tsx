import { useState } from 'react'
import type { Spell, Weapon } from '@shared/types'
import {
  attackKindOf,
  chosenRider,
  damageGroups,
  damageSetup,
  diceKey,
  facesByGroup,
  SAVAGE_ATTACKER_TRAIT,
  savageKey,
  totalDamage,
  WEAPON_GROUP,
  type ChosenRider,
  type DamageGroup,
  type DamageSetup
} from '@/domain/damage'
import { fillDice } from '@/domain/diceEntry'
import { RIDER_DICE } from '@/domain/riderDice'
import { useModifiers } from '@/hooks/useModifiers'
import { useScoredCharacter } from '@/hooks/useScoredCharacter'
import { offerName } from '@/state/namePrompt'
import { catalog, usePlayStore } from '@/state/session'
import { UNARMED_TARGET, useUiStore } from '@/state/uiStore'
import { DiceFields } from './DiceFields'
import { Modal } from './Modal'
import { SmiteSection, useSmite } from './SmiteSection'

export function DamageDialog(): React.JSX.Element | null {
  const target = useUiStore((s) => s.damageFor)
  if (target === null) return null
  const weapon = target === UNARMED_TARGET ? null : catalog.weaponById(target)
  return weapon === undefined ? null : <Damage key={target} weapon={weapon} />
}

interface CheckProps {
  label: string
  checked: boolean
  onChange(checked: boolean): void
}

function Check({ label, checked, onChange }: CheckProps): React.JSX.Element {
  return (
    <label className="sheet-dialog__check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

/** What holds from one attack to the next: the weapon's grip, the riders that are up and what is being hit. */
interface Standing {
  riders: string[]
  twoHanded: boolean
  vsFiend: boolean
}

/**
 * The damage of one hit: the weapon, the riders on it and their dice, rolled here or typed in from the table. Nothing here is saved
 * or logged; the one thing that changes the sheet is the "Cast it now" button, which casts the smite like its card does.
 */
function Damage({ weapon }: { weapon: Weapon | null }): React.JSX.Element | null {
  const close = useUiStore((s) => s.closeDamage)
  const [setup] = useState<DamageSetup | null>(() => {
    const play = usePlayStore.getState().play
    return play && damageSetup(play, catalog, attackKindOf(weapon), useUiStore.getState().smiteRolledAt)
  })
  const [standing, setStanding] = useState<Standing>(() => ({
    riders: setup?.running ?? [],
    twoHanded: weapon?.properties.some((p) => p.name === 'Two-Handed') ?? false,
    vsFiend: false
  }))
  // Each attack is a fresh roll: a new number remounts it with nothing filled in.
  const [attack, setAttack] = useState(1)
  // The last smite cast from here. The "Who got it?" prompt would sit inert behind the dialog, so it is offered on the way out.
  const [named, setNamed] = useState<Spell | null>(null)
  if (!setup) return null

  const done = (): void => {
    close()
    if (named) offerName(named)
  }

  return (
    <Modal title={`Damage: ${weapon?.name ?? 'Unarmed Strike'}`} onClose={done}>
      <Attack
        key={attack}
        weapon={weapon}
        // The smite cast before the dialog opened belongs to the first attack only.
        setup={attack === 1 ? setup : { ...setup, prior: null }}
        standing={standing}
        onStanding={(patch) => setStanding((old) => ({ ...old, ...patch }))}
        onCast={setNamed}
        onNext={() => setAttack(attack + 1)}
      />
    </Modal>
  )
}

interface AttackProps {
  weapon: Weapon | null
  setup: DamageSetup
  standing: Standing
  onStanding(patch: Partial<Standing>): void
  onCast(spell: Spell): void
  onNext(): void
}

function Attack({ weapon, setup, standing, onStanding, onCast, onNext }: AttackProps): React.JSX.Element {
  const character = useScoredCharacter()
  const mods = useModifiers()
  const smite = useSmite(setup, onCast)
  const [crit, setCrit] = useState(false)
  const [cleave, setCleave] = useState(false)
  const [savage, setSavage] = useState(false)
  const [texts, setTexts] = useState<Record<string, string[]>>({})
  const { riders, twoHanded, vsFiend } = standing

  const toggled: ChosenRider[] = setup.offered.filter((s) => riders.includes(s.id)).map((s) => chosenRider(s, s.level))
  const chosen = smite.spell ? [chosenRider(smite.spell, smite.level), ...toggled] : toggled
  const groups = damageGroups({ weapon, character, mods, crit, twoHanded, cleave, vsFiend, riders: chosen })
  const isSavage = savage && weapon !== null
  const total = totalDamage(groups, facesByGroup(groups, texts, isSavage))

  const rollAll = (): void =>
    setTexts((old) => {
      const next = { ...old }
      for (const group of groups) {
        const keys = [diceKey(group.id, group.sides), ...(isSavage && group.id === WEAPON_GROUP ? [savageKey(group.sides)] : [])]
        for (const key of keys) next[key] = fillDice(old[key] ?? [], group.count, group.sides)
      }
      return next
    })

  return (
    <>
      <div className="sheet-dialog__options">
        <Check label="Critical hit" checked={crit} onChange={setCrit} />
        {weapon?.damage.versatile && <Check label="Two-handed" checked={twoHanded} onChange={(on) => onStanding({ twoHanded: on })} />}
        {weapon?.mastery?.known && weapon.mastery.name === 'Cleave' && <Check label="Cleave hit (second target)" checked={cleave} onChange={setCleave} />}
        {setup.smites.some((s) => RIDER_DICE[s.id]?.extraVsFiend) && <Check label="Target is a Fiend or Undead" checked={vsFiend} onChange={(on) => onStanding({ vsFiend: on })} />}
        {setup.offered.map((s) => (
          <Check
            key={s.id}
            label={s.name}
            checked={riders.includes(s.id)}
            onChange={(on) => onStanding({ riders: on ? [...riders, s.id] : riders.filter((id) => id !== s.id) })}
          />
        ))}
        {weapon && catalog.traitById(SAVAGE_ATTACKER_TRAIT) && <Check label="Savage Attacker (once per turn)" checked={savage} onChange={setSavage} />}
      </div>

      {setup.smites.length > 0 && <SmiteSection smite={smite} smites={setup.smites} />}

      <ul className="damage-groups">
        {groups.map((group) => (
          <GroupDice key={group.id} group={group} savage={isSavage && group.id === WEAPON_GROUP} texts={texts} onChange={(key, next) => setTexts((old) => ({ ...old, [key]: next }))} />
        ))}
      </ul>

      <p className="sheet-dialog__total" aria-live="polite">
        {total.missing > 0 ? (
          `${total.missing} ${total.missing === 1 ? 'die' : 'dice'} to roll (so far ${total.total})`
        ) : (
          <>
            <strong>{total.total}</strong> damage: {total.byType.map((t) => `${t.amount} ${t.type}`).join(', ')}
          </>
        )}
      </p>
      <div className="sheet-dialog__actions">
        <button type="button" className="btn btn--action" disabled={total.missing === 0} onClick={rollAll}>
          Roll all
        </button>
        <button type="button" className="btn" onClick={onNext}>
          Next attack
        </button>
      </div>
    </>
  )
}

/** "2d10 + 4", "4d8", or the flat number of an Unarmed Strike. */
function formulaOf({ count, sides, flat }: DamageGroup): string {
  if (count === 0) return String(flat)
  if (flat === 0) return `${count}d${sides}`
  return `${count}d${sides} ${flat > 0 ? '+' : '−'} ${Math.abs(flat)}`
}

interface GroupDiceProps {
  group: DamageGroup
  /** Whether Savage Attacker's second roll is asked for. */
  savage: boolean
  texts: Record<string, string[]>
  onChange(key: string, texts: string[]): void
}

function GroupDice({ group, savage, texts, onChange }: GroupDiceProps): React.JSX.Element {
  const { label, type, count, sides } = group
  const field = (key: string, name: string): React.JSX.Element => <DiceFields label={name} count={count} sides={sides} texts={texts[key] ?? []} onChange={(next) => onChange(key, next)} />
  return (
    <li>
      <p className="damage-groups__name">
        {label}: {formulaOf(group)} {type}
      </p>
      {count > 0 && field(diceKey(group.id, sides), label)}
      {savage && count > 0 && (
        <>
          <p className="muted">Savage Attacker: second roll, the higher one counts.</p>
          {field(savageKey(sides), `${label} second roll`)}
        </>
      )}
    </li>
  )
}
