import { useEffect } from 'react'
import { useUiStore } from '@/state/uiStore'
import { prefersReducedMotion } from './prefersReducedMotion'

const FLASH_MS = 1800
/** Inset, so the scrolling rails cannot clip it. */
const LIT = { outline: '3px solid var(--second-lit)', outlineOffset: '-3px' }
const DIM = { outline: '3px solid transparent', outlineOffset: '-3px' }

let running: Animation | null = null

/**
 * Scrolls to an element, focuses it and pulses an outline round it. The pulse is a Web Animation, so it neither replaces nor
 * restarts the element's own CSS animation, and it outlives the request that asked for it.
 */
function flashElement(key: string): void {
  const el = document.querySelector<HTMLElement>(`[data-find="${CSS.escape(key)}"]`)
  if (!el) {
    console.warn(`Nothing on the page carries data-find="${key}"`)
    return
  }
  running?.cancel()
  el.scrollIntoView({ block: 'center' })
  if (!el.hasAttribute('tabindex') && !el.matches('button, input, select, a[href]')) el.tabIndex = -1
  el.focus({ preventScroll: true })
  // With reduced motion the outline just stays lit for the same time.
  running = el.animate(prefersReducedMotion() ? [LIT, LIT] : [LIT, DIM, LIT, DIM, LIT, DIM], FLASH_MS)
}

/** Carries out `uiStore.flash` once the render that reveals its target is in the page. Mounted once, in `App`. */
export function useFlash(): void {
  const flash = useUiStore((s) => s.flash)
  const clearFlash = useUiStore((s) => s.clearFlash)
  useEffect(() => {
    if (!flash) return
    flashElement(flash.key)
    clearFlash() // so a later remount does not replay it
  }, [flash, clearFlash])
}
