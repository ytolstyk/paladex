import { rollDie, type Rand, secureRand } from './dice'

/**
 * Dice the player enters or has rolled, one text field each. The text is kept as typed (a half-typed or wrong number stays on screen
 * and is marked); this is where it becomes a number.
 */

/** A face of a die with `sides` sides, or null when the text is not one. */
export function parseDie(text: string, sides: number): number | null {
  if (!/^\s*\d{1,3}\s*$/.test(text)) return null
  const face = Number(text)
  return isFace(face, sides) ? face : null
}

export const isFace = (face: number, sides: number): boolean => Number.isInteger(face) && face >= 1 && face <= sides

/** The faces of `count` fields, or null while any is missing or wrong. Fields beyond `count` are ignored. */
export function parseDice(texts: readonly string[], count: number, sides: number): number[] | null {
  const faces: number[] = []
  for (let i = 0; i < count; i++) {
    const face = parseDie(texts[i] ?? '', sides)
    if (face === null) return null
    faces.push(face)
  }
  return faces
}

/** Roll into the empty fields only: what the player typed from a real die stays. */
export function fillDice(texts: readonly string[], count: number, sides: number, rand: Rand = secureRand): string[] {
  return Array.from({ length: count }, (_, i) => {
    const text = texts[i] ?? ''
    return text.trim() === '' ? String(rollDie(sides, rand)) : text
  })
}
