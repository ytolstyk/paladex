import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PAINTING,
  DEFAULT_PORTRAIT_PREFS,
  HELM_PAINTING,
  PAINTINGS,
  isPaintingId,
  neighborPainting,
  paintingFileNames,
  parsePortraitPrefs,
  shownFace
} from './portraits'

describe('parsePortraitPrefs', () => {
  it('reads a stored choice', () => {
    expect(parsePortraitPrefs('{"painting":"wings4","helm":false}')).toEqual({ painting: 'wings4', helm: false })
  })

  it('falls back field by field', () => {
    expect(parsePortraitPrefs('{"painting":"nope","helm":false}')).toEqual({ painting: DEFAULT_PAINTING, helm: false })
    expect(parsePortraitPrefs('{"painting":"wings4","helm":"yes"}')).toEqual({ painting: 'wings4', helm: true })
  })

  it.each([null, '', 'not json', '"wings4"', 'null', `{"painting":"wings4","x":"${'a'.repeat(300)}"}`])(
    'gives the defaults for %s',
    (raw) => {
      expect(parsePortraitPrefs(raw)).toEqual(DEFAULT_PORTRAIT_PREFS)
    }
  )
})

describe('shownFace', () => {
  it('puts the helm on the default portrait while initiative is set', () => {
    expect(shownFace(DEFAULT_PORTRAIT_PREFS, 17)).toBe(HELM_PAINTING)
    expect(shownFace(DEFAULT_PORTRAIT_PREFS, null)).toBe(DEFAULT_PAINTING)
  })

  it('leaves it off when the player turned that off', () => {
    expect(shownFace({ painting: DEFAULT_PAINTING, helm: false }, 17)).toBe(DEFAULT_PAINTING)
  })

  it('never swaps another chosen painting', () => {
    expect(shownFace({ painting: 'wings6', helm: true }, 17)).toBe('wings6')
  })
})

describe('the gallery', () => {
  it('has unique ids that include the default and the helmed twin', () => {
    const ids = PAINTINGS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(isPaintingId(DEFAULT_PAINTING) && isPaintingId(HELM_PAINTING)).toBe(true)
  })

  it('wraps at both ends', () => {
    const first = PAINTINGS[0].id
    const last = PAINTINGS[PAINTINGS.length - 1]!.id
    expect(neighborPainting(first, -1)).toBe(last)
    expect(neighborPainting(last, 1)).toBe(first)
  })

  // The folder is git-ignored, so a checkout may have none. A partial set would silently drop every painting.
  it('has either no files or every file for every painting', () => {
    const dir = resolve(import.meta.dirname, '../assets/portraits')
    const found = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.jpg')) : []
    if (found.length === 0) return
    const wanted = PAINTINGS.flatMap(({ id }) => Object.values(paintingFileNames(id)))
    expect([...found].sort()).toEqual(wanted.sort())
  })
})
