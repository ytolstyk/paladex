import { z } from 'zod'
import {
  ABILITIES,
  CONDITIONS,
  DEATH_SAVE_KINDS,
  DEATH_SAVE_LIMIT,
  DEFAULT_BLESS_DIE,
  DEFAULT_INSPIRATION_DIE,
  EXHAUSTION_MAX,
  emptyDeathSaves,
  REMEMBERED_FAILURES_LIMIT,
  emptyScoreChanges,
  emptyTurn,
  INITIATIVE_MAX,
  INITIATIVE_MIN,
  LOG_CAP,
  MAX_ITEMS_OFF,
  MAX_SCORE_EFFECTS,
  MAX_SCORE_ORDER,
  MAX_BUFFS,
  MAX_BUFF_MODS,
  BUFF_STATS,
  isBuffMod,
  BUFF_PRESET_IDS,
  MAX_TIMERS,
  LOG_KINDS,
  HEALING_DIE_SIDES,
  ITEM_ACTIONS,
  ITEM_BONUS_MAX,
  ITEM_COUNT_MAX,
  ITEM_DICE_MAX,
  ITEM_NAME_MAX,
  MAX_HEALING_ITEMS,
  type HealingDieSides,
  PAYMENT_KINDS,
  ROLES,
  SCHEMA_VERSION,
  SCORE_EFFECT_KINDS,
  SCORE_EFFECT_RESTS,
  SCORE_LABEL_MAX,
  SCORE_LOG_MODES,
  SCORE_MAX,
  SCORE_UNTIL_MAX,
  SCORE_VALUE_MIN,
  TARGET_MAX,
  TURN_STEPS,
  type BaseOverride,
  type ScoreChanges,
  OVERRIDE_RANGE,
  OVERRIDE_STATS,
  type ConditionId,
  type Overrides
} from './constants'

// Runtime (zod) consumers: main process only. Renderer and preload use `import type` from here,
// and take constants from ./constants.

/** Structured, not free text: the UI renders it, so wording can change without migrating saved state. */
const LogEntrySchema = z.object({
  t: z.number(),
  kind: z.enum(LOG_KINDS),
  spellId: z.string().max(100).optional(),
  featureId: z.string().max(100).optional(),
  level: z.number().int().optional(),
  via: z.enum(PAYMENT_KINDS).optional(),
  /** Spell whose concentration this action ended. */
  endedSpellId: z.string().max(100).optional(),
  counterId: z.string().max(100).optional(),
  /** Signed: negative = spent / damage taken, positive = restored / healed. For `initiative`, the value set. */
  amount: z.number().int().optional(),
  /** Die size of a Bardic Inspiration or Bless entry. */
  die: z.number().int().optional(),
  /** The turn step a `turn-step` entry changed, and whether it is now marked (true) or cleared (false). */
  step: z.enum(TURN_STEPS).optional(),
  /** Also whether a `condition` entry's condition now applies (true) or ended (false). */
  on: z.boolean().optional(),
  condition: z.enum(CONDITIONS).optional(),
  /** Which tally a `death-save` entry changed; `amount` is how many are marked after it and `on` whether one was added (true) or taken back (false). */
  save: z.enum(DEATH_SAVE_KINDS).optional(),
  /** A `score` entry: the ability, what changed, and the player's name for the cause. `on` = applied (true) or ended (false). */
  ability: z.enum(ABILITIES).optional(),
  mode: z.enum(SCORE_LOG_MODES).optional(),
  label: z.string().max(SCORE_LABEL_MAX).optional().catch(undefined),
  /** Which number an `override` entry set; `amount` is the new one, and is absent when it went back to the sheet's. */
  stat: z.enum(OVERRIDE_STATS).optional(),
  /** Who a `cast` or `target` entry's spell is on; on a `condition` or `condition-source` entry, who caused the condition. */
  target: z.string().max(TARGET_MAX).optional().catch(undefined),
  /** On a `target` entry: the `t` of the casting it named. */
  at: z.number().optional().catch(undefined)
})

/**
 * Read entry by entry like the timers: a name this build does not know is dropped, not a reason to refuse the save. Kept in the list's order, once each.
 * (A `condition` log entry is stricter, like `step`: see its note in CLAUDE.md.)
 */
const ConditionsSchema = z
  .array(z.unknown())
  .default([])
  .transform((entries) => CONDITIONS.filter((id) => entries.includes(id)))

/** Read stat by stat: a damaged number is dropped, never a reason to refuse the save. */
const OverridesSchema = z
  .unknown()
  .optional()
  .transform((raw): Overrides => {
    const out: Overrides = {}
    if (typeof raw !== 'object' || raw === null) return out
    for (const stat of OVERRIDE_STATS) {
      const { min, max } = OVERRIDE_RANGE[stat]
      const parsed = z.object({ value: z.number().int().min(min).max(max), sheetWas: z.number().int() }).safeParse((raw as Record<string, unknown>)[stat])
      if (parsed.success) out[stat] = parsed.data
    }
    return out
  })

/** Read entry by entry, like the overrides. */
const ConditionSourcesSchema = z
  .unknown()
  .optional()
  .transform((raw): Partial<Record<ConditionId, string>> => {
    const out: Partial<Record<ConditionId, string>> = {}
    if (typeof raw !== 'object' || raw === null) return out
    for (const id of CONDITIONS) {
      const name = (raw as Record<string, unknown>)[id]
      if (typeof name === 'string' && name.length > 0 && name.length <= TARGET_MAX) out[id] = name
    }
    return out
  })

/** A damaged tally falls back to none, so one bad number cannot make the whole save unreadable. */
const DeathTallySchema = z.number().int().min(0).max(DEATH_SAVE_LIMIT).catch(0).default(0)

const TimerSchema = z
  .object({
    spellId: z.string().max(100),
    remaining: z.number().int().min(0),
    total: z.number().int().min(1),
    at: z.number().optional().catch(undefined),
    target: z.string().max(TARGET_MAX).optional().catch(undefined)
  })
  // A hand-edited timer that has more left than it began with would draw a bar past full.
  .transform((t) => ({ ...t, remaining: Math.min(t.remaining, t.total) }))

/** Spelled out (not built from INSPIRATION_DICE) so the inferred type is the literal union 6 | 8 | 10 | 12. */
const BlessDieSchema = z.union([z.literal(4), z.literal(6), z.literal(8)])
const InspirationDieSchema = z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)])

/** A list read entry by entry: a damaged one is dropped, never the whole save. Held to `max` entries. */
function eachValid<T>(schema: z.ZodType<T>, max: number) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((entries): T[] => entries.flatMap((e) => { const parsed = schema.safeParse(e); return parsed.success ? [parsed.data] : [] }).slice(0, max))
}

const HealingItemSchema = z
  .object({
    id: z.string().min(1).max(60),
    name: z.string().min(1).max(ITEM_NAME_MAX),
    dice: z.number().int().min(0).max(ITEM_DICE_MAX),
    sides: z.custom<HealingDieSides>((v) => (HEALING_DIE_SIDES as readonly unknown[]).includes(v)),
    bonus: z.number().int().min(0).max(ITEM_BONUS_MAX),
    count: z.number().int().min(0).max(ITEM_COUNT_MAX),
    action: z.enum(ITEM_ACTIONS).catch('bonus')
  })
  // Heals nothing: not a healing item.
  .refine((item) => item.dice > 0 || item.bonus > 0)

const ScoreSchema = z.number().int().min(SCORE_VALUE_MIN).max(SCORE_MAX)

const ScoreEffectSchema = z.object({
  id: z.string().min(1).max(60),
  ability: z.enum(ABILITIES),
  kind: z.enum(SCORE_EFFECT_KINDS),
  value: ScoreSchema,
  label: z.string().max(SCORE_LABEL_MAX).catch(''),
  until: z.string().max(SCORE_UNTIL_MAX).catch(''),
  endsOn: z.enum(SCORE_EFFECT_RESTS).nullable().catch(null)
})

const BuffModSchema = z
  .object({ stat: z.enum(BUFF_STATS), value: z.number().int() })
  .refine(isBuffMod)

const BuffSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().max(SCORE_LABEL_MAX).catch(''),
  until: z.string().max(SCORE_UNTIL_MAX).catch(''),
  endsOn: z.enum(SCORE_EFFECT_RESTS).nullable().catch(null),
  preset: z.enum(BUFF_PRESET_IDS).nullable().catch(null),
  spellId: z.string().max(100).nullable().catch(null),
  weaponId: z.string().max(100).nullable().catch(null),
  mods: eachValid(BuffModSchema, MAX_BUFF_MODS)
})
  // Neither a name nor a number: not an effect.
  .refine((b) => b.label !== '' || b.mods.length > 0)

const BaseOverrideSchema = z.object({ value: ScoreSchema, sheetWas: z.number().int().min(0).max(SCORE_MAX) })

/** Every part is read entry by entry: one damaged or missing part is dropped, never the save (or its neighbours). */
const ScoreChangesSchema = z
  .object({
    // `.optional()`: without it a missing key fails the object, and the outer `.catch` would drop every effect with it.
    base: z.unknown().optional().transform((raw): ScoreChanges['base'] => {
      const out: Partial<Record<(typeof ABILITIES)[number], BaseOverride>> = {}
      if (typeof raw !== 'object' || raw === null) return out
      for (const ability of ABILITIES) {
        const parsed = BaseOverrideSchema.safeParse((raw as Record<string, unknown>)[ability])
        if (parsed.success) out[ability] = parsed.data
      }
      return out
    }),
    itemsOff: eachValid(z.string(), MAX_ITEMS_OFF),
    effects: eachValid(ScoreEffectSchema, MAX_SCORE_EFFECTS),
    // Never fails (a failure here would take every effect with it). Absent stays distinct from empty: see `ScoreChanges.order`.
    order: z.unknown().optional().transform((raw): ScoreChanges['order'] => {
      if (raw === undefined || raw === null) return null
      const out: Partial<Record<(typeof ABILITIES)[number], string[]>> = {}
      if (typeof raw !== 'object') return out
      for (const ability of ABILITIES) {
        const keys = (raw as Record<string, unknown>)[ability]
        if (Array.isArray(keys)) out[ability] = keys.filter((k): k is string => typeof k === 'string').slice(0, MAX_SCORE_ORDER)
      }
      return out
    })
  })
  .catch(() => emptyScoreChanges())
  .default(() => emptyScoreChanges())

/**
 * Live play state. Unknown fields are tolerated; every field added after v1 MUST use `.default()`.
 * Bumping SCHEMA_VERSION requires a `migrate` step below plus a frozen fixture test.
 */
export const PlayStateSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  slotsUsed: z.record(z.string(), z.number().int().min(0)).default({}),
  vitals: z.object({
    hp: z.number().int(),
    hpMax: z.number().int().min(1),
    tempHp: z.number().int().min(0).default(0),
    ac: z.number().int().min(0)
  }),
  /** Spell id currently concentrated on, if any, or `OTHER_CONCENTRATION` (not in the catalog's spells). */
  concentration: z.string().nullable().default(null),
  /** Counter id -> amount used. */
  counters: z.record(z.string(), z.number().int().min(0)).default({}),
  /** Chosen (non-always-prepared) spell ids. */
  prepared: z.array(z.string()).max(200).default([]),
  roleOverrides: z.record(z.string(), z.enum(ROLES)).default({}),
  /** Spell ids the player starred. The grid pins them in a "Favorites" group, ordered by level then name (the order here is only the order they were starred in). */
  favorites: z.array(z.string().max(100)).max(200).default([]),
  turn: z
    .object({
      slotSpellCast: z.boolean().default(false),
      bonusActionSpent: z.boolean().default(false),
      actionSpent: z.boolean().default(false),
      moved: z.boolean().default(false),
      reactionSpent: z.boolean().default(false),
      castsSinceNewTurn: z.number().int().min(0).default(0)
    })
    .default(() => emptyTurn()),
  /**
   * This combat's initiative, set on the dial. Null until rolled; it is never cleared by a rest. An impossible value (a
   * hand-edited file, a later version with a narrower dial) falls back to "not set" rather than failing the whole save.
   */
  initiative: z.number().int().min(INITIATIVE_MIN).max(INITIATIVE_MAX).nullable().catch(null).default(null),
  /** Bardic Inspiration granted to this character by someone else: whether it is held, and the die the Bard gave. */
  inspiration: z
    .object({
      held: z.boolean().default(false),
      die: InspirationDieSchema.catch(DEFAULT_INSPIRATION_DIE).default(DEFAULT_INSPIRATION_DIE)
    })
    .default(() => ({ held: false, die: DEFAULT_INSPIRATION_DIE })),
  /** Bless on this character (their own or another caster's): whether it is on, and the die it adds. Marked by hand; rolling does not spend it. */
  bless: z
    .object({
      held: z.boolean().catch(false).default(false),
      die: BlessDieSchema.catch(DEFAULT_BLESS_DIE).default(DEFAULT_BLESS_DIE)
    })
    .catch(() => ({ held: false, die: DEFAULT_BLESS_DIE }))
    .default(() => ({ held: false, die: DEFAULT_BLESS_DIE })),
  /**
   * Heroic Inspiration (2024 rules): held or not, never more than one. Unlike Bardic Inspiration it does not run out, so a rest leaves it alone;
   * it is spent to reroll any die just rolled. Anything that is not true reads as not held.
   */
  heroicInspiration: z.boolean().catch(false).default(false),
  /** Conditions on the character right now (2024 names, see `CONDITIONS`). Rests leave them alone: ending one is the table's call. */
  conditions: ConditionsSchema,
  /** Who or what caused an active condition, when the player says ("Strahd"). Never required. */
  conditionSources: ConditionSourcesSchema,
  /** Numbers the player set by hand. See `domain/overrides.ts`. */
  overrides: OverridesSchema,
  /** Exhaustion level, 0 to 6. A long rest takes one off. A damaged number reads as none. */
  exhaustion: z.number().int().min(0).max(EXHAUSTION_MAX).catch(0).default(0),
  /** Death saving throws marked so far. Both are 0 above 0 hit points; `reconcile` clears them on a sheet that says otherwise. */
  deathSaves: z
    .object({ successes: DeathTallySchema, failures: DeathTallySchema })
    // Not an object at all (null, text): the same as none, never a reason to refuse the save.
    .catch(() => emptyDeathSaves())
    .default(() => emptyDeathSaves()),
  /** Whether the failures of the last fall count again at the next one (a table ruling the player switches on). */
  carryDeathFailures: z.boolean().catch(false).default(false),
  /** The failures of the last fall that had any, kept until a long rest whether or not they carry over. */
  rememberedFailures: z.number().int().min(0).max(REMEMBERED_FAILURES_LIMIT).catch(0).default(0),
  /** What the player has changed about the ability scores (curses, items, a corrected base). See `domain/scores.ts`. */
  scoreChanges: ScoreChangesSchema,
  /** Effects on the character that change numbers other than ability scores (`domain/modifiers.ts`). Read entry by entry. */
  buffs: eachValid(BuffSchema, MAX_BUFFS).default([]),
  /**
   * Running duration timers, ticked by "New turn". Read entry by entry: one damaged timer is dropped, it does not make the whole
   * save unreadable. A timer for an unknown spell, or a second one for the same spell, is dropped by `reconcile`.
   */
  timers: z
    .array(z.unknown())
    .default([])
    .transform((entries) => entries.flatMap((e) => { const t = TimerSchema.safeParse(e); return t.success ? [t.data] : [] }).slice(0, MAX_TIMERS)),
  /** Healing potions and items carried. Read item by item: a damaged one is dropped, never the save. */
  healingItems: eachValid(HealingItemSchema, MAX_HEALING_ITEMS).default([]),
  log: z
    .array(LogEntrySchema)
    .default([])
    .transform((entries) => entries.slice(-LOG_CAP))
})

export type PlayState = z.infer<typeof PlayStateSchema>
export type LogEntry = z.infer<typeof LogEntrySchema>

/** Upgrade older persisted shapes to the current schema. v1 is the first version, so this is identity. */
export function migrate(raw: unknown): unknown {
  return raw
}

export type ParseResult = { ok: true; state: PlayState } | { ok: false; reason: string }

export function parsePlayState(raw: unknown): ParseResult {
  const result = PlayStateSchema.safeParse(migrate(raw))
  if (result.success) return { ok: true, state: result.data }
  return { ok: false, reason: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }
}
