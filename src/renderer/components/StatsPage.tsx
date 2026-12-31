import { findKey } from '@/domain/findKeys'
import { memo, useMemo, useState } from 'react'
import type { ScoreChanges } from '@shared/constants'
import type { AbilityId, SkillProficiency } from '@shared/types'
import { unarmedStrike } from '@/domain/attacks'
import { signed } from '@/domain/derived'
import { buildStats, PASSIVE_BASE, type AbilityStat } from '@/domain/stats'
import { partsText, saveTag, saveTagText, spellNumbers, type Part, type SaveTag } from '@/domain/modifiers'
import { breakdownOf } from '@/domain/scores'
import { isScoreAltered, scoreLayers } from '@/domain/scoreText'
import { useModifiers } from '@/hooks/useModifiers'
import { useScoredCharacter } from '@/hooks/useScoredCharacter'
import { selectBless, selectConditions, selectScoreChanges } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { ExhaustionNote } from './ExhaustionNote'
import { OverridesSection } from './OverridesSection'
import { PaintingStrip } from './PaintingStrip'
import { ScoreEditor } from './ScoreEditor'

const PROFICIENCY_WORD: Record<SkillProficiency | 'none', string> = { none: 'not proficient', proficient: 'proficient', expertise: 'expertise' }

/** The lozenge that says whether the character is trained: hollow (no), filled (proficient) or ringed (expertise). */
function Mark({ level }: { level: SkillProficiency | 'none' }): React.JSX.Element {
  return <span className="stat-mark" data-level={level} role="img" aria-label={PROFICIENCY_WORD[level]} title={PROFICIENCY_WORD[level]} />
}

interface AbilityCardProps {
  ability: AbilityStat
  changes: ScoreChanges
  /** The proficiency bonus, signed. */
  proficiency: string
  editing: boolean
  onAdjust(): void
  /** What is added to the saving throw right now. */
  parts: readonly Part[]
  tag: SaveTag | null
}

/** One ability: its modifier and score, what makes the score when that needs saying, and its saving throw. */
function AbilityCard({ ability, changes, proficiency, editing, onAdjust, parts, tag }: AbilityCardProps): React.JSX.Element {
  const breakdown = breakdownOf(catalog.character, changes, ability.id)
  const altered = isScoreAltered(breakdown)
  // A plain sheet score needs no explanation; an item or a change does.
  const layered = altered || breakdown.items.length > 0
  return (
    <article className="stat-card" data-find={findKey.ability(ability.id)} data-proficient={ability.save.proficient || undefined} data-altered={altered || undefined}>
      <h3 className="stat-card__name">{ability.name}</h3>
      <p className="stat-card__modifier" title={`Score ${ability.score}`}>
        <span className="stat-card__value">{signed(ability.modifier)}</span>
        <span className="stat-card__score">{ability.score}</span>
      </p>
      {layered && (
        <ul className="stat-card__layers" aria-label={`What makes ${ability.name}`}>
          {scoreLayers(breakdown).map((layer) => (
            <li key={layer.key} data-inactive={layer.note ? true : undefined}>
              {layer.text}
              {layer.note && ` (${layer.note})`}
            </li>
          ))}
        </ul>
      )}
      <p
        data-find={findKey.save(ability.id)}
        className="stat-card__save"
        title={[`${signed(ability.modifier)} modifier`, ability.save.proficient ? `${proficiency} proficiency` : 'not proficient', partsText(parts)].filter(Boolean).join(', ')}
      >
        <Mark level={ability.save.proficient ? 'proficient' : 'none'} />
        <span className="stat-card__save-label">Saving throw</span>
        <span className="stat-card__save-value">{signed(ability.save.modifier)}</span>
      </p>
      {tag && (
        <p className="stat-card__tag" title={tag.cause}>
          {saveTagText(tag)}
        </p>
      )}
      <button type="button" className="link-button stat-card__adjust" aria-expanded={editing} aria-label={`Adjust ${ability.name}`} onClick={onAdjust}>
        Adjust
      </button>
    </article>
  )
}

/** One big number with its name, and a word under it when the number alone does not say what it is. */
function NumberCard({ find, name, value, note, title }: { find: string; name: string; value: string | number; note?: string; title?: string }): React.JSX.Element {
  return (
    <article className="stat-card stat-card--passive" data-find={find}>
      <h3 className="stat-card__name">{name}</h3>
      <p className="stat-card__modifier" title={title}>
        <span className="stat-card__value">{value}</span>
      </p>
      {note && <p className="muted">{note}</p>}
    </article>
  )
}

/**
 * The "Stats" view: each ability's modifier and saving throw, the passive scores and the skills. The numbers are derived
 * (`domain/stats.ts`) from the scores in force, with no aura or spell bonus. "Adjust" on an ability opens what makes its score:
 * the base, items and temporary effects.
 */
export const StatsPage = memo(function StatsPage(): React.JSX.Element {
  const character = useScoredCharacter()
  const changes = usePlayStore(selectScoreChanges)
  const mods = useModifiers()
  const stats = useMemo(() => buildStats(character, mods), [character, mods])
  const conditions = usePlayStore(selectConditions)
  const bless = usePlayStore(selectBless)
  const { dc: saveDc, attack: attackBonus } = spellNumbers(character, mods)
  const [editing, setEditing] = useState<AbilityId | null>(null)
  const bonus = signed(character.proficiencyBonus)
  const unarmed = unarmedStrike(character, mods)

  return (
    <div className="spell-grid stats">
      <PaintingStrip />
      <p className="attack-strip muted">
        Numbers include the effects on you, your aura and exhaustion; passive scores are base numbers. A lit diamond means proficiency ({bonus}); a
        ringed one, expertise ({signed(character.proficiencyBonus * 2)}).{bless.held && ` Bless: add 1d${bless.die} to saves and attack rolls.`}
      </p>

      <ExhaustionNote />

      <section className="spell-level" aria-label="Attacks and spellcasting">
        <h2 className="spell-level__title">Attacks &amp; spellcasting</h2>
        <div className="spell-level__cards stat-cards stat-cards--passive">
          <NumberCard find={findKey.number('spellAttack')} name="Spell attack" value={signed(attackBonus)} title={[`${character.spellcastingAbility.toUpperCase()} modifier, ${bonus} proficiency`, partsText(mods.spellAttack)].filter(Boolean).join(', ')} />
          <NumberCard find={findKey.number('spellDc')} name="Spell save DC" value={saveDc} title={partsText(mods.spellDc) || undefined} />
          <NumberCard find={findKey.number('unarmed')} name="Unarmed Strike" value={signed(unarmed.toHit)} title={[`STR modifier, ${bonus} proficiency`, partsText(mods.unarmed)].filter(Boolean).join(', ')} note={`to hit, ${unarmed.flatDamage} ${unarmed.damageType}`} />
          <NumberCard find={findKey.number('grapple')} name="Grapple / Shove" value={unarmed.grappleShoveDc} note="save DC" />
          <NumberCard find={findKey.number('speed')} name="Speed" value={`${mods.speed.total} ft`} title={partsText(mods.speed.parts) || undefined} note={mods.speed.stoppedBy ?? undefined} />
        </div>
      </section>

      <section className="spell-level" aria-label="Ability scores and saving throws">
        <h2 className="spell-level__title">Abilities &amp; saving throws</h2>
        <div className="spell-level__cards stat-cards">
          {stats.abilities.map((ability) => (
            <AbilityCard
              key={ability.id}
              ability={ability}
              changes={changes}
              proficiency={bonus}
              parts={mods.saves[ability.id]}
              tag={saveTag(ability.id, conditions)}
              editing={editing === ability.id}
              onAdjust={() => setEditing((open) => (open === ability.id ? null : ability.id))}
            />
          ))}
        </div>
        {editing && <ScoreEditor key={editing} ability={editing} onClose={() => setEditing(null)} />}
      </section>

      <section className="spell-level" aria-label="Passive scores">
        <h2 className="spell-level__title">Passive scores</h2>
        <div className="spell-level__cards stat-cards stat-cards--passive">
          {stats.passives.map((passive) => (
            <NumberCard key={passive.id} find={findKey.passive(passive.id)} name={`Passive ${passive.name}`} value={passive.value} title={`${PASSIVE_BASE} ${signed(passive.modifier)}`} />
          ))}
        </div>
      </section>

      <section className="spell-level" aria-label="Skills">
        <h2 className="spell-level__title">Skills</h2>
        <ul className="skill-list">
          {stats.skills.map((skill) => (
            <li key={skill.id} data-find={findKey.skill(skill.id)} className="skill-row" data-level={skill.proficiency ?? 'none'}>
              <Mark level={skill.proficiency ?? 'none'} />
              <span className="skill-row__name">{skill.name}</span>
              <span className="skill-row__ability">{skill.ability.toUpperCase()}</span>
              <span className="skill-row__value">{signed(skill.modifier)}</span>
            </li>
          ))}
        </ul>
      </section>

      <OverridesSection />
    </div>
  )
})
