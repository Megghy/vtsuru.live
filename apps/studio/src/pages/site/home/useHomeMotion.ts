import { useEffect, useState } from 'react'

export type IndexSectionId = 'flagship' | 'obs-widgets' | 'features' | 'streamers'

const SECTION_IDS: readonly IndexSectionId[] = ['flagship', 'obs-widgets', 'features', 'streamers']

interface HomeScrollState {
  scrollY: number
  scrollProgress: number
  isScrolled: boolean
  activeSectionId: IndexSectionId | null
  isReduced: boolean
}

export function useHomeScroll(): HomeScrollState {
  const [state, setState] = useState<HomeScrollState>({
    scrollY: 0,
    scrollProgress: 0,
    isScrolled: false,
    activeSectionId: null,
    isReduced: false,
  })

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = media.matches
    let rafId = 0

    const measure = () => {
      rafId = 0
      const scrollY = window.scrollY
      const docHeight = document.documentElement.scrollHeight - window.innerHeight
      const scrollProgress = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0
      const isScrolled = scrollY > 18

      let activeSectionId: IndexSectionId | null = null
      const marker = window.innerHeight * 0.32
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id)
        if (!el) continue
        const rect = el.getBoundingClientRect()
        if (rect.top <= marker && rect.bottom > 96) {
          activeSectionId = id
        }
      }

      setState((prev) => {
        if (
          Math.abs(prev.scrollY - scrollY) < 1 &&
          Math.abs(prev.scrollProgress - scrollProgress) < 0.002 &&
          prev.isScrolled === isScrolled &&
          prev.activeSectionId === activeSectionId &&
          prev.isReduced === reduced
        ) {
          return prev
        }
        return {
          scrollY,
          scrollProgress,
          isScrolled,
          activeSectionId,
          isReduced: reduced,
        }
      })
    }

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(measure)
      }
    }

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reduced = e.matches
      schedule()
    }

    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    media.addEventListener('change', handleMotionChange)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      media.removeEventListener('change', handleMotionChange)
    }
  }, [])

  return state
}

export function useAnimatedNumber(target: number, isReduced: boolean): number {
  const [display, setDisplay] = useState(target)

  useEffect(() => {
    if (isReduced || target <= 0) {
      return
    }
    const startVal = Math.max(0, Math.round(target * 0.88))
    const startTime = performance.now()
    const duration = 680
    let rafId = 0

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(startVal + (target - startVal) * eased))
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step)
      }
    }

    rafId = window.requestAnimationFrame(step)
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [target, isReduced])

  return isReduced || target <= 0 ? target : display
}
