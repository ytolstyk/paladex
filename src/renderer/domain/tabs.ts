/**
 * Where a key moves the focus in a row of tabs (the ARIA tabs pattern): the arrows step and wrap, Home and End jump to the
 * ends. Null for any other key, which the tabs leave alone.
 */
export function tabIndexForKey(key: string, current: number, count: number): number | null {
  switch (key) {
    case 'ArrowRight':
      return (current + 1) % count
    case 'ArrowLeft':
      return (current - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}

/** Which view of the sheet's stage is showing. */
export type StageTab = 'spells' | 'attacks' | 'traits' | 'stats'
