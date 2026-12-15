import { nextTick, onUnmounted, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'

export interface RouteEnterMotionOptions {
  /** 起始透明度，默认 0.42 */
  fromOpacity?: number
  /** 起始 Y 偏移像素，默认 6 */
  fromY?: number
  /** 动画时长（ms），默认 165 */
  duration?: number
  /** 是否跳过首次匹配前的变化（仅在路由真实切换时触发） */
  onlyOnChange?: boolean
}

/**
 * 为 KeepAlive 工作台路由容器附加轻量 GPU 入场过渡（WAAPI），
 * 自动遵守 `prefers-reduced-motion` 并在卸载或连切路由时清理在途动画。
 */
export function useRouteEnterMotion(
  targetRef: Readonly<Ref<HTMLElement | null>>,
  options: RouteEnterMotionOptions = {},
) {
  const { fromOpacity = 0.42, fromY = 6, duration = 165, onlyOnChange = false } = options
  const route = useRoute()
  let activeAnim: Animation | null = null

  watch(
    () => route.path,
    async (nextPath, prevPath) => {
      if (onlyOnChange && (!prevPath || nextPath === prevPath)) return
      if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        return
      }
      await nextTick()
      const el = targetRef.value
      if (!el || typeof el.animate !== 'function') return
      activeAnim?.cancel()
      activeAnim = el.animate(
        [
          { opacity: fromOpacity, transform: `translate3d(0, ${fromY}px, 0)` },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        ],
        {
          duration,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      )
      activeAnim.addEventListener(
        'finish',
        () => {
          activeAnim = null
        },
        { once: true },
      )
    },
  )

  onUnmounted(() => {
    activeAnim?.cancel()
    activeAnim = null
  })
}
