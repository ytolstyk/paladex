import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WOUND_MARKS } from '@/domain/wounds'
import { WOUND_PLACEMENT } from './woundLayout'

describe('WOUND_PLACEMENT', () => {
  it('has a place for every mark, and none for a mark that does not exist', () => {
    expect(Object.keys(WOUND_PLACEMENT).sort()).toEqual(WOUND_MARKS.map((m) => m.id).sort())
  })

  it('keeps every mark on the window', () => {
    for (const place of Object.values(WOUND_PLACEMENT)) {
      expect(place.x).toBeGreaterThanOrEqual(0)
      expect(place.x).toBeLessThanOrEqual(100)
      expect(place.size).toBeGreaterThan(0)
      if (place.anchor === 'window') expect(place.y >= 0 && place.y <= 100).toBe(true)
    }
  })

  it('only drips hang from the top edge', () => {
    for (const mark of WOUND_MARKS) expect(WOUND_PLACEMENT[mark.id].anchor === 'top-edge').toBe(mark.shape === 'drip')
  })
})

describe('styles/wounds.css', () => {
  const css = readFileSync(resolve(import.meta.dirname, '../styles/wounds.css'), 'utf8')

  it('uses palette tokens only (no hex or rgb literals)', () => {
    // The header comment names the rule; strip comments before looking for literals.
    const code = css.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(code).not.toMatch(/\brgba?\(/)
  })

  it('is left out of High Contrast, like the backdrop texture', () => {
    expect(css).toMatch(/\[data-theme='contrast'\]\s+\.wounds\s*{[^}]*display:\s*none/)
  })

  it('never takes a click, and each window says where a drip hangs from', () => {
    expect(css).toMatch(/\.wounds\s*{[^}]*pointer-events:\s*none/)
    expect(css).toMatch(/\.wounds\s*{[^}]*--wound-anchor-top:/)
    expect(css).toMatch(/html\[data-view='companion'\]\s+\.wounds\s*{[^}]*--wound-anchor-top:/)
  })
})
