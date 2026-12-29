'use client'

import { useEffect, useSyncExternalStore, type RefObject } from 'react'
import { useInView } from '@/lib/motion'
import { prefersReducedMotion, REDUCED_MOTION } from './motionPreference'

export { prefersReducedMotion }

function subscribeMotion(onChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false)
}

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
export const mix = (from: number, to: number, t: number) => from + (to - from) * t
export const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

export const ease = {
  out: (t: number) => 1 - (1 - t) ** 3,
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
}

/** A repeatable random source, so a drawing looks the same on every visit. */
export function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The same idea with the generator the reviewer and signature drawings were composed with. */
export function parkMiller(seed: number) {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return (state - 1) / 2147483646
  }
}

/** Canvas drawings pick their own palette, so they need to know the active theme. */
export const isDarkTheme = () => document.documentElement.classList.contains('dark')

/** Runs once per frame with the elapsed seconds until it returns false or is stopped. */
export function frameLoop(step: (seconds: number) => boolean | void) {
  let frame = 0
  let last = 0
  const tick = (now: number) => {
    const seconds = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    last = now
    if (step(seconds) === false) return
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}

/** Drives `step` from 0 to 1. Reduced motion goes straight to the final frame, even mid-way. */
export function tween(milliseconds: number, step: (progress: number) => void, onDone?: () => void) {
  if (prefersReducedMotion() || milliseconds <= 0) {
    step(1)
    onDone?.()
    return () => {}
  }
  let elapsed = 0
  return frameLoop((seconds) => {
    elapsed += seconds * 1000
    const progress = prefersReducedMotion() ? 1 : Math.min(1, elapsed / milliseconds)
    step(progress)
    if (progress < 1) return true
    onDone?.()
    return false
  })
}

/** A continuous loop that only runs on screen, in a visible tab and with motion allowed. */
export function useFrameLoop(
  scope: RefObject<HTMLElement | null>,
  step: RefObject<((seconds: number) => void) | null>,
  enabled = true,
) {
  const inView = useInView(scope)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!enabled || !inView || reduced) return
    return frameLoop((seconds) => step.current?.(seconds))
  }, [enabled, inView, reduced, step])
}

export type CanvasSize = { width: number; height: number; density: number }

/**
 * Keeps a canvas as sharp as the screen and as large as its box. `draw` works in CSS pixels and
 * also runs again when the theme changes, because canvas colors do not follow CSS variables.
 */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  draw: (context: CanvasRenderingContext2D, size: CanvasSize) => void,
) {
  const context = canvas.getContext('2d')
  const size: CanvasSize = { width: 0, height: 0, density: 1 }
  const redraw = () => {
    if (!context || !size.width || !size.height) return
    context.setTransform(size.density, 0, 0, size.density, 0, 0)
    context.clearRect(0, 0, size.width, size.height)
    // Shadows and line styles must not leak into the next frame.
    context.save()
    draw(context, size)
    context.restore()
  }
  const fit = () => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const density = Math.min(2, window.devicePixelRatio || 1)
    if (width === size.width && height === size.height && density === size.density) return
    Object.assign(size, { width, height, density })
    canvas.width = Math.round(width * density)
    canvas.height = Math.round(height * density)
    redraw()
  }
  const resizes = new ResizeObserver(fit)
  resizes.observe(canvas)
  // Zooming or changing monitors can alter the density while the box keeps its size.
  window.addEventListener('resize', fit)
  const themes = new MutationObserver(redraw)
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  fit()
  return {
    size,
    redraw,
    destroy() {
      resizes.disconnect()
      themes.disconnect()
      window.removeEventListener('resize', fit)
    },
  }
}
