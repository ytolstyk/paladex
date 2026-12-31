import type { FindTarget } from '@/domain/finder'
import type { StageTab } from '@/domain/tabs'
import { create } from 'zustand'
import type { CastTime, TraitKind, TraitWhen } from '@shared/types'
import type { DiceRoll } from '@/domain/dice'
import type { FacetId } from '@/domain/facets'
import { NO_FILTERS, type Filters, type Intent } from '@/domain/filters'
import type { SortKey } from '@/domain/order'
import type { RestKind } from '@/domain/rests'
import { NO_TRAIT_FILTERS, type TraitFilters } from '@/domain/traits'
import { DEFAULT_VIEW_PREFS, parseViewPrefs, serializeViewPrefs, type ViewPrefs } from '@/domain/viewPrefs'
import type { PaintingId } from '@/domain/portraits'

/** localStorage key for the remembered filters and sort. A view preference like the theme: never in the play state. */
export const VIEW_STORAGE_KEY = 'paladex.view'

export type ViewId = 'sheet' | 'settings'

export type { StageTab }

/** `damageFor` when it is the Unarmed Strike, not a weapon. */
export const UNARMED_TARGET = 'unarmed'

/** The id of the search field (on the spells tab and on the Feats & traits tab, never both at once), so `/` can focus it without reaching into a component. */
export const SEARCH_INPUT_ID = 'spell-search'

/** The yes/no filters; each is one toggle on the bar or in the filter panel. */
export type FilterFlag = 'noConcentration' | 'ritualOnly' | 'castableNow' | 'showAll'

/**
 * View-only state: what the player is currently looking for. Deliberately separate from PlayState so filters are
 * never saved to disk and never enter the undo history.
 */
interface UiStore {
  /** Which page fills the window. Settings replaces the rail and spell grid; the banner and footer stay. */
  view: ViewId
  closeSettings(): void
  toggleSettings(): void
  /** In-session only: like the settings page it is not a filter, so it is not remembered. */
  stageTab: StageTab
  setStageTab(tab: StageTab): void
  /** The "find anything" box (Cmd/Ctrl+K). */
  finderOpen: boolean
  openFinder(): void
  closeFinder(): void
  /**
   * Shows where a search result is: closes what covers it, switches tab and asks for a flash. `reveal` is a card the filters may
   * be hiding; the stage pins it rather than touching the filters. All in one update, since a tab change drops an older pin.
   */
  goTo(target: FindTarget): void
  revealId: string | null
  dismissReveal(): void
  /** The element (`data-find`) waiting to be scrolled to and flashed; `n` makes a repeat a new request. */
  flash: { key: string; n: number } | null
  clearFlash(): void
  /**
   * The turn chart, docked beside the stage. In-session view state: it is not remembered between launches, and it is kept (not
   * shown) while the settings page is up. Not part of `toggleSettings`: the chart is meant to stay open while you play.
   */
  chartOpen: boolean
  toggleChart(): void
  closeChart(): void
  /** The list of recent steps above the footer, where one can be undone, changed or removed. In-session; closed by the settings page. */
  historyOpen: boolean
  toggleHistory(): void
  closeHistory(): void
  /**
   * The roll the dice tray is showing, if any. In-session view state: the roll itself is never saved; what it did (set the
   * initiative, spent the die) was already written through the play store when it was rolled (`state/rolls.ts`). `id` is new
   * for every roll, so a repeat is a new show.
   */
  roll: { id: number; roll: DiceRoll } | null
  showRoll(roll: DiceRoll): void
  closeRoll(): void
  /** The painting open at full size, if any. In-session view state. */
  viewer: PaintingId | null
  openViewer(painting: PaintingId): void
  closeViewer(): void
  /**
   * The casting the "Who got it?" prompt is asking about (`at`: when it was cast). `draft` is typed text not yet saved, null when
   * untouched; it lives here so the next cast can save it first, and so it survives a visit to Settings.
   */
  namePrompt: { spellId: string; at: number; draft: string | null } | null
  openNamePrompt(spellId: string, at: number): void
  setNameDraft(draft: string | null): void
  closeNamePrompt(): void
  /** The weapon (or `UNARMED_TARGET`) whose damage is being rolled, if any. */
  damageFor: string | null
  /** The `t` of the smite casting whose dice have been rolled, so the next attack does not add it again. */
  smiteRolledAt: number | null
  markSmiteRolled(t: number): void
  openDamage(target: string): void
  closeDamage(): void
  shortRestOpen: boolean
  openShortRest(): void
  closeShortRest(): void
  /** The healing item being used, by id, if any. */
  usingItem: string | null
  openUseItem(id: string): void
  closeUseItem(): void
  /** The spell, feature or weapon shown in the detail drawer, by id (`spell:...` / `feature:...` / `weapon:...`). */
  detailId: string | null
  openDetail(id: string): void
  closeDetail(): void
  /** The rest whose light is currently washing over the page (a visual flourish only). `n` restarts it on a repeat. */
  restGlow: { kind: RestKind; n: number } | null
  glowRest(kind: RestKind): void
  clearRestGlow(): void
  filters: Filters
  /** How the spell grid is ordered and headed. Kept by `clear`: it is a way of reading the list, not a filter. */
  sort: SortKey
  setSort(sort: SortKey): void
  toggleIntent(intent: Intent): void
  toggleCastTime(time: CastTime): void
  toggleFacet(facet: FacetId, value: string): void
  setFlag(flag: FilterFlag, on: boolean): void
  setQuery(query: string): void
  /** Clears the narrowing filters; keeps the "show all" view choice. */
  clear(): void
  /** What the Feats & traits tab is narrowed by. In-session like the tab itself: not remembered between launches. */
  traitFilters: TraitFilters
  setTraitQuery(query: string): void
  toggleTraitKind(kind: TraitKind): void
  toggleTraitWhen(when: TraitWhen): void
  clearTraitFilters(): void
}

function readStoredView(): ViewPrefs {
  try {
    return parseViewPrefs(localStorage.getItem(VIEW_STORAGE_KEY))
  } catch {
    // Storage unavailable (blocked or corrupt profile): start with nothing filtered.
    return DEFAULT_VIEW_PREFS
  }
}

export function toggleIn<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
}

const initialView = readStoredView()

/** Whether something that owns the keyboard is up: the sheet's shortcuts are off behind it. */
export const isModalOpen = (s: UiStore): boolean =>
  s.roll !== null || s.viewer !== null || s.finderOpen || s.damageFor !== null || s.shortRestOpen || s.usingItem !== null

let rollSeq = 0
let flashSeq = 0

export const useUiStore = create<UiStore>((set) => ({
  view: 'sheet',
  closeSettings: () => set({ view: 'sheet' }),
  toggleSettings: () =>
    // Opening settings also closes the detail drawer, so it cannot linger behind the page.
    set((s) => (s.view === 'settings' ? { view: 'sheet' } : { view: 'settings', detailId: null, historyOpen: false })),
  stageTab: 'spells',
  setStageTab: (stageTab) => set({ stageTab }),
  finderOpen: false,
  openFinder: () => set({ finderOpen: true }),
  closeFinder: () => set({ finderOpen: false }),
  goTo: ({ key, tab, reveal }) =>
    set((s) => ({
      finderOpen: false,
      view: 'sheet',
      detailId: null,
      historyOpen: false,
      stageTab: tab ?? s.stageTab,
      revealId: reveal ?? (tab ? null : s.revealId),
      flash: { key, n: ++flashSeq }
    })),
  revealId: null,
  dismissReveal: () => set({ revealId: null }),
  flash: null,
  clearFlash: () => set({ flash: null }),
  chartOpen: false,
  toggleChart: () => set((s) => ({ chartOpen: !s.chartOpen })),
  closeChart: () => set({ chartOpen: false }),
  historyOpen: false,
  toggleHistory: () => set((s) => ({ historyOpen: !s.historyOpen })),
  closeHistory: () => set({ historyOpen: false }),
  roll: null,
  showRoll: (roll) => set({ roll: { id: ++rollSeq, roll } }),
  closeRoll: () => set({ roll: null }),
  viewer: null,
  openViewer: (viewer) => set({ viewer }),
  closeViewer: () => set({ viewer: null }),
  namePrompt: null,
  openNamePrompt: (spellId, at) => set({ namePrompt: { spellId, at, draft: null } }),
  setNameDraft: (draft) => set((s) => ({ namePrompt: s.namePrompt && { ...s.namePrompt, draft } })),
  closeNamePrompt: () => set({ namePrompt: null }),
  damageFor: null,
  smiteRolledAt: null,
  markSmiteRolled: (smiteRolledAt) => set({ smiteRolledAt }),
  openDamage: (damageFor) => set({ damageFor }),
  closeDamage: () => set({ damageFor: null }),
  shortRestOpen: false,
  openShortRest: () => set({ shortRestOpen: true }),
  closeShortRest: () => set({ shortRestOpen: false }),
  usingItem: null,
  openUseItem: (usingItem) => set({ usingItem }),
  closeUseItem: () => set({ usingItem: null }),
  detailId: null,
  openDetail: (id) => set({ detailId: id }),
  closeDetail: () => set({ detailId: null }),
  restGlow: null,
  glowRest: (kind) => set((s) => ({ restGlow: { kind, n: (s.restGlow?.n ?? 0) + 1 } })),
  clearRestGlow: () => set({ restGlow: null }),
  filters: { ...initialView.filters },
  sort: initialView.sort,
  setSort: (sort) => set({ sort }),
  toggleIntent: (intent) => set((s) => ({ filters: { ...s.filters, intents: toggleIn(s.filters.intents, intent) } })),
  toggleCastTime: (time) => set((s) => ({ filters: { ...s.filters, castTimes: toggleIn(s.filters.castTimes, time) } })),
  toggleFacet: (facet, value) =>
    set((s) => ({
      filters: { ...s.filters, facets: { ...s.filters.facets, [facet]: toggleIn(s.filters.facets[facet], value) } }
    })),
  setFlag: (flag, on) => set((s) => ({ filters: { ...s.filters, [flag]: on } })),
  setQuery: (query) => set((s) => ({ filters: { ...s.filters, query } })),
  clear: () => set((s) => ({ filters: { ...NO_FILTERS, showAll: s.filters.showAll } })),
  traitFilters: NO_TRAIT_FILTERS,
  setTraitQuery: (query) => set((s) => ({ traitFilters: { ...s.traitFilters, query } })),
  toggleTraitKind: (kind) => set((s) => ({ traitFilters: { ...s.traitFilters, kinds: toggleIn(s.traitFilters.kinds, kind) } })),
  toggleTraitWhen: (when) => set((s) => ({ traitFilters: { ...s.traitFilters, whens: toggleIn(s.traitFilters.whens, when) } })),
  clearTraitFilters: () => set({ traitFilters: NO_TRAIT_FILTERS })
}))

// A pinned search result belongs to the moment it was asked for: the player changing tab or filters lets it go.
useUiStore.subscribe((s, prev) => {
  if (s.revealId === null || s.revealId !== prev.revealId) return
  if (s.stageTab !== prev.stageTab || s.filters !== prev.filters || s.traitFilters !== prev.traitFilters) useUiStore.setState({ revealId: null })
})

// Remember the filters and sort. Keystrokes in the search box replace `filters` too, but the search text is not kept, so
// comparing the serialized form skips those and writes only when a remembered choice changed.
let remembered = serializeViewPrefs(useUiStore.getState().filters, useUiStore.getState().sort)
useUiStore.subscribe((s, prev) => {
  if (s.filters === prev.filters && s.sort === prev.sort) return
  const next = serializeViewPrefs(s.filters, s.sort)
  if (next === remembered) return
  remembered = next
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, next)
  } catch {
    // Storage unavailable: the choices still apply for this session.
  }
})
