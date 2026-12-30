import { LOG_CAP, TARGET_MAX } from '@shared/constants'
import type { LogEntry, PlayState } from '@shared/schema'
import type { Spell } from '@shared/types'
import type { ActionResult } from './actions'
import { COALESCE_MS, undoKey } from './undo'

/**
 * Who a spell was cast on: an optional, free-text note (party members and monsters are not modelled). One casting is named by its
 * spell and `at`, the time it was cast or marked: the running timer and the `cast` log line each carry the name, and either may be
 * missing (a "Mark…" timer has no cast line, a long timer can outlive it, an instantaneous spell has no timer).
 */

/** Whether "who got it?" is a question worth asking: the spell lands on allies or enemies. */
export const affectsOthers = (spell: Spell): boolean => spell.targets.includes('ally') || spell.targets.includes('enemy')

export const cleanTarget = (text: string): string => text.trim().slice(0, TARGET_MAX).trim()

export const splitNames = (text: string): string[] =>
  text
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)

const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** Add the name to the list, or take it out. A name that would not fit is left off rather than cut in half. */
export function toggleName(text: string, name: string): string {
  const names = splitNames(text)
  const rest = names.filter((n) => !sameName(n, name))
  if (rest.length < names.length) return rest.join(', ')
  const added = [...names, name].join(', ')
  return added.length > TARGET_MAX ? names.join(', ') : added
}

/** Names used before, one by one, newest first: from casts and running timers only, so a corrected typo does not come back. */
export function knownNames(play: Pick<PlayState, 'log' | 'timers'>, limit: number): string[] {
  // Timers first: the list is read backwards, and a name on a long-running spell must not outrank what was just cast. They matter
  // only when their cast line is gone.
  const used = [...play.timers.flatMap((t) => (t.target ? [t.target] : [])), ...play.log.flatMap((e) => (e.kind === 'cast' && e.target ? [e.target] : []))]
  const out: string[] = []
  for (let i = used.length - 1; i >= 0 && out.length < limit; i--) {
    for (const name of splitNames(used[i]!)) {
      if (out.length < limit && !out.some((n) => sameName(n, name))) out.push(name)
    }
  }
  return out
}

const isCastOf = (entry: LogEntry, spellId: string, at: number): boolean => entry.kind === 'cast' && entry.spellId === spellId && entry.t === at

/** The newest `cast` line of a spell, or with `at`, the one made then. */
export function lastCast(log: readonly LogEntry[], spellId: string, at?: number): LogEntry | undefined {
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i]!
    if (entry.kind === 'cast' && entry.spellId === spellId && (at === undefined || entry.t === at)) return entry
  }
  return undefined
}

const isTimerOf = (timer: PlayState['timers'][number], spellId: string, at: number | null): boolean => timer.spellId === spellId && (timer.at ?? null) === at

/**
 * The name recorded for one casting ('' for none), or null when that casting is no longer on the sheet at all (undone, or gone from
 * both the timers and the log).
 */
export function targetOf(play: Pick<PlayState, 'log' | 'timers'>, spellId: string, at: number | null): string | null {
  const timer = play.timers.find((t) => isTimerOf(t, spellId, at))
  if (timer) return timer.target ?? ''
  const entry = at === null ? undefined : lastCast(play.log, spellId, at)
  return entry ? (entry.target ?? '') : null
}

/** A copy with the name set, or with none (the key is removed, so a replay compares equal). */
function named<T extends { target?: string }>(item: T, target: string): T {
  if ((item.target ?? '') === target) return item
  const copy = { ...item }
  if (target) copy.target = target
  else delete copy.target
  return copy
}

/** Name (or with '' un-name) one casting. Null when that casting is gone or already says this. */
export function setTarget(state: PlayState, spellId: string, at: number | null, text: string, now: number): ActionResult | null {
  const target = cleanTarget(text)
  const timers = state.timers.map((t) => (isTimerOf(t, spellId, at) ? named(t, target) : t))
  const log = state.log.map((e) => (at !== null && isCastOf(e, spellId, at) ? named(e, target) : e))
  if (timers.every((t, i) => t === state.timers[i]) && log.every((e, i) => e === state.log[i])) return null

  const entry: LogEntry = { t: now, kind: 'target', spellId, ...(at === null ? {} : { at }), ...(target ? { target } : {}) }
  // Naming the same casting again straight away replaces the line, as the undo step does.
  const last = log.at(-1)
  const isRetype = last?.kind === 'target' && last.spellId === spellId && last.at === entry.at && now - last.t <= COALESCE_MS
  return {
    state: { ...state, timers, log: [...(isRetype ? log.slice(0, -1) : log), entry].slice(-LOG_CAP) },
    undo: { kind: 'edit', key: undoKey.target(spellId, at) },
    entry
  }
}
