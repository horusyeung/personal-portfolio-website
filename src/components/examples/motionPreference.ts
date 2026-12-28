// Separate from demoKit, so Home does not load the drawing tools before a demo opens.
export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/** For event handlers and frames, which need the preference at that moment. */
export const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches
