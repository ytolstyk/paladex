import { describe, expect, it } from 'vitest'
import { hpLostShare, WOUND_MARKS, woundCount } from './wounds'

describe('WOUND_MARKS', () => {
  it('are ordered by the loss that brings them, so the first n are the ones on show', () => {
    const ats = WOUND_MARKS.map((m) => m.at)
    expect(ats).toEqual([...ats].sort((a, b) => a - b))
    expect(ats.every((at) => at > 0 && at <= 1)).toBe(true)
  })

  it('have a stable id each (a mark already on the window is not redrawn when another joins)', () => {
    expect(new Set(WOUND_MARKS.map((m) => m.id)).size).toBe(WOUND_MARKS.length)
  })

  it('only the last one waits for the character to be down', () => {
    expect(WOUND_MARKS.filter((m) => m.at === 1)).toHaveLength(1)
  })
})

describe('hpLostShare', () => {
  it('is how much of the maximum has gone, held to 0 and 1', () => {
    expect(hpLostShare(52, 52)).toBe(0)
    expect(hpLostShare(26, 52)).toBe(0.5)
    expect(hpLostShare(0, 52)).toBe(1)
    expect(hpLostShare(-9, 52)).toBe(1)
    expect(hpLostShare(70, 52)).toBe(0)
    expect(hpLostShare(10, 0)).toBe(0)
  })
})

describe('woundCount', () => {
  it('is nothing for a healthy character (and one above maximum), and every mark at 0 hit points', () => {
    expect(woundCount(52, 52)).toBe(0)
    expect(woundCount(60, 52)).toBe(0)
    expect(woundCount(0, 52)).toBe(WOUND_MARKS.length)
    expect(woundCount(-5, 52)).toBe(WOUND_MARKS.length)
  })

  it('only grows as hit points fall, one hit point at a time, and shrinks again on healing', () => {
    let last = 0
    for (let hp = 52; hp >= 0; hp--) {
      const count = woundCount(hp, 52)
      expect(count).toBeGreaterThanOrEqual(last)
      last = count
    }
    expect(woundCount(40, 52)).toBeLessThan(woundCount(10, 52))
  })

  it('keeps the last mark for 0 hit points: a single hit point left is still hurt, not down', () => {
    expect(woundCount(1, 52)).toBe(WOUND_MARKS.length - 1)
  })

  it('a loss that lands exactly on a threshold counts it (floating point does not decide)', () => {
    // 13 of 26 is 0.5 lost, and 0.5 is a threshold of its own mark.
    expect(woundCount(13, 26)).toBe(WOUND_MARKS.filter((m) => m.at <= 0.5).length)
    expect(woundCount(7, 10)).toBe(WOUND_MARKS.filter((m) => m.at <= 0.3).length) // 1 - 7/10 is 0.30000000000000004
  })

  it('shows the first mark early enough to be noticed, but not for a scratch', () => {
    expect(woundCount(50, 52)).toBe(0)
    expect(woundCount(47, 52)).toBeGreaterThan(0)
  })
})
