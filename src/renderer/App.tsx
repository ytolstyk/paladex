import { useEffect } from 'react'
import { AttacksPage } from './components/AttacksPage'
import { Backdrop } from './components/Backdrop'
import { BlessPanel } from './components/BlessPanel'
import { ConditionsPanel } from './components/ConditionsPanel'
import { Finder } from './components/Finder'
import { FilterBar } from './components/FilterBar'
import { CarriedSavesPanel, DeathSavesPanel } from './components/DeathSavesPanel'
import { DetailDrawer } from './components/DetailDrawer'
import { DiceTray } from './components/DiceTray'
import { DamageDialog } from './components/DamageDialog'
import { ItemsPanel } from './components/ItemsPanel'
import { ShortRestDialog } from './components/ShortRestDialog'
import { UseItemDialog } from './components/UseItemDialog'
import { Footer } from './components/Footer'
import { ResourcePanel } from './components/ResourcePanel'
import { EffectsPanel } from './components/EffectsPanel'
import { PortraitViewer } from './components/PortraitViewer'
import { RecentCasts } from './components/RecentCasts'
import { RestGlow } from './components/RestGlow'
import { SettingsPage } from './components/SettingsPage'
import { SlotTracker } from './components/SlotTracker'
import { SpellGrid } from './components/SpellGrid'
import { STAGE_PANEL_ID, StageTabs, stageTabId } from './components/StageTabs'
import { StatsPage } from './components/StatsPage'
import { Toast } from './components/Toast'
import { TargetPrompt } from './components/TargetPrompt'
import { TablePanel } from './components/TablePanel'
import { TimerPanel } from './components/TimerPanel'
import { TraitMatches } from './components/TraitMatches'
import { TraitsPage } from './components/TraitsPage'
import { TurnChart } from './components/TurnChart'
import { TurnPanel } from './components/TurnPanel'
import { UndoHistory } from './components/UndoHistory'
import { UnreadableState } from './components/UnreadableState'
import { VitalsBanner } from './components/VitalsBanner'
import { SheetWounds } from './components/Wounds'
import { useFlash } from './hooks/useFlash'
import { useShortcuts } from './hooks/useShortcuts'
import { usePlayStore } from './state/session'
import { useUiStore } from './state/uiStore'

export function App(): React.JSX.Element {
  const view = useUiStore((s) => s.view)
  const stageTab = useUiStore((s) => s.stageTab)
  const chartOpen = useUiStore((s) => s.chartOpen)
  const historyOpen = useUiStore((s) => s.historyOpen)
  const status = usePlayStore((s) => s.status)
  const init = usePlayStore((s) => s.init)
  const recovered = usePlayStore((s) => s.recoveredFromBackup)
  useShortcuts()
  useFlash()

  useEffect(() => {
    void init()
  }, [init])

  if (status === 'loading') {
    return (
      <div className="app app--loading" aria-busy="true">
        <Backdrop />
      </div>
    )
  }
  if (status === 'unreadable') return <UnreadableState />

  return (
    // The chart is drawn beside the stage on the sheet only; its open state is kept while settings is up.
    <div className="app" data-chart={(chartOpen && view === 'sheet') || undefined}>
      <Backdrop />
      <VitalsBanner />
      {view === 'settings' ? (
        <SettingsPage />
      ) : (
        <>
          {/* Two columns by meaning: what you use on your turn (left, never moved or covered) and what is on you (right). In a
              narrow window, or with the turn chart open, `.side` stacks them into the one left column. */}
          <div className="side">
            <aside className="rail rail--turn" aria-label="Your turn">
              <DeathSavesPanel />
              <BlessPanel />
              <TurnPanel />
              <SlotTracker />
              <TimerPanel />
              <ResourcePanel />
            </aside>
            <aside className="rail rail--you" aria-label="On you">
              <TablePanel />
              <ConditionsPanel />
              <EffectsPanel />
              <ItemsPanel />
              <CarriedSavesPanel />
            </aside>
          </div>
          <main className="stage">
            <StageTabs />
            {recovered && (
              <p className="notice">Your latest save was damaged, so the previous backup was loaded. Check your slots and HP.</p>
            )}
            {/* Search, sort and filters describe spells, so they belong to the spells view only; the feats view has a search of its own. */}
            <div id={STAGE_PANEL_ID} className="stage-panel" role="tabpanel" aria-labelledby={stageTabId(stageTab)}>
              {stageTab === 'spells' && (
                <>
                  <RecentCasts />
                  <FilterBar />
                  <SpellGrid />
                  <TraitMatches />
                </>
              )}
              {stageTab === 'attacks' && <AttacksPage />}
              {stageTab === 'traits' && <TraitsPage />}
              {stageTab === 'stats' && <StatsPage />}
            </div>
          </main>
        </>
      )}
      {/* Beside the stage on the sheet; kept mounted (hidden) on the settings page so its focus and state survive the round trip. */}
      {chartOpen && <TurnChart hidden={view !== 'sheet'} />}
      <Footer />
      <SheetWounds />
      {historyOpen && view === 'sheet' && <UndoHistory />}
      <DetailDrawer />
      {/* One stack, so the prompt and the toast cannot cover each other. */}
      <div className="notices">
        {view === 'sheet' && <TargetPrompt />}
        <Toast />
      </div>
      <DiceTray />
      <ShortRestDialog />
      <DamageDialog />
      <UseItemDialog />
      <PortraitViewer />
      <Finder />
      <RestGlow />
    </div>
  )
}
