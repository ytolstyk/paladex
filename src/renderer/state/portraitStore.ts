import { create } from 'zustand'
import { DEFAULT_PORTRAIT_PREFS, parsePortraitPrefs, type PaintingId, type PortraitPrefs } from '@/domain/portraits'

/** localStorage key for the portrait choice. A view preference like the theme: never in the play state, never undone. */
export const PORTRAIT_STORAGE_KEY = 'paladex.portrait'

export interface PortraitStore extends PortraitPrefs {
  setPainting(painting: PaintingId): void
  setHelm(helm: boolean): void
}

function readStored(): PortraitPrefs {
  try {
    return parsePortraitPrefs(localStorage.getItem(PORTRAIT_STORAGE_KEY))
  } catch {
    // Storage unavailable (blocked or corrupt profile): the defaults apply for this session.
    return DEFAULT_PORTRAIT_PREFS
  }
}

export const usePortraitStore = create<PortraitStore>((set, get) => {
  const update = (change: Partial<PortraitPrefs>): void => {
    set(change) // Apply first; persisting must never delay the visible change.
    const { painting, helm } = get()
    try {
      localStorage.setItem(PORTRAIT_STORAGE_KEY, JSON.stringify({ painting, helm }))
    } catch {
      // Storage unavailable: the choice still applies for this session.
    }
  }
  return {
    ...readStored(),
    setPainting: (painting) => {
      if (painting !== get().painting) update({ painting })
    },
    setHelm: (helm) => {
      if (helm !== get().helm) update({ helm })
    }
  }
})
