export { AnimatePresence, LayoutGroup, Motion, MotionConfig, motion } from 'motion-v'
export { default as MotionContentSwap } from './MotionContentSwap.vue'
export { default as PageSkeleton, type PageSkeletonVariant } from './PageSkeleton.vue'
export {
  MOTION_EASE_IN_OUT,
  MOTION_EASE_OUT,
  MOTION_SPRING_GENTLE,
  MOTION_SPRING_SNAPPY,
  MOTION_SWAP_TRANSITION,
  MOTION_TAB_SPRING,
  REVEAL_PRESETS,
  type RevealPresetConfig,
  type RevealPresetName,
} from './presets'
export {
  MotionRevealPlugin,
  revealAllIn,
  shouldSkipMotion,
  vReveal,
  type RevealBindingValue,
  type RevealOptions,
} from './reveal'
export { useRouteEnterMotion, type RouteEnterMotionOptions } from './useRouteEnterMotion'
