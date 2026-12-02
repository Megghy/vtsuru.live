import type { LucideIcon } from 'lucide-react'
import {
  Clapperboard,
  Gamepad2,
  Heart,
  MessageSquareText,
  Mic,
  Music2,
  Radio,
  Sparkles,
  Star,
  Wand2,
} from 'lucide-react'

interface IndexAmbientBackdropProps {
  scrollY: number
  scrollProgress: number
  isReduced: boolean
}

interface FloatingGlyph {
  id: string
  icon: LucideIcon
  posClass: string
  sizeClass: string
  spinRate: number
  swayX: number
  waveY: number
  phase: number
  tone: 'brand' | 'sakura' | 'amber'
  far?: boolean
}

const FLOATING_GLYPHS: readonly FloatingGlyph[] = [
  {
    id: 'spark-tl',
    icon: Sparkles,
    posClass: 'left-[5%] top-[13%]',
    sizeClass: 'size-6',
    spinRate: 4.2,
    swayX: 16,
    waveY: 56,
    phase: 0.2,
    tone: 'brand',
  },
  {
    id: 'music-tr',
    icon: Music2,
    posClass: 'left-[91%] top-[16%]',
    sizeClass: 'size-7',
    spinRate: -4.8,
    swayX: -20,
    waveY: 64,
    phase: 1.4,
    tone: 'sakura',
  },
  {
    id: 'star-mid-l',
    icon: Star,
    posClass: 'left-[3.5%] top-[39%]',
    sizeClass: 'size-5',
    spinRate: 5.5,
    swayX: 14,
    waveY: 44,
    phase: 2.3,
    tone: 'amber',
    far: true,
  },
  {
    id: 'danmu-mid-r',
    icon: MessageSquareText,
    posClass: 'left-[93%] top-[41%]',
    sizeClass: 'size-6',
    spinRate: -3.6,
    swayX: -18,
    waveY: 58,
    phase: 3.1,
    tone: 'brand',
  },
  {
    id: 'mic-l',
    icon: Mic,
    posClass: 'left-[6.5%] top-[62%]',
    sizeClass: 'size-6',
    spinRate: 4.5,
    swayX: 20,
    waveY: 70,
    phase: 4.2,
    tone: 'sakura',
  },
  {
    id: 'gamepad-r',
    icon: Gamepad2,
    posClass: 'left-[89%] top-[64%]',
    sizeClass: 'size-7',
    spinRate: -5.0,
    swayX: -16,
    waveY: 52,
    phase: 5.0,
    tone: 'amber',
    far: true,
  },
  {
    id: 'heart-bl',
    icon: Heart,
    posClass: 'left-[4.5%] top-[83%]',
    sizeClass: 'size-5',
    spinRate: 4.6,
    swayX: 14,
    waveY: 60,
    phase: 0.9,
    tone: 'sakura',
  },
  {
    id: 'clapper-br',
    icon: Clapperboard,
    posClass: 'left-[92%] top-[84%]',
    sizeClass: 'size-6',
    spinRate: -4.0,
    swayX: -16,
    waveY: 54,
    phase: 2.7,
    tone: 'brand',
  },
  {
    id: 'radio-top',
    icon: Radio,
    posClass: 'left-[47%] top-[9%]',
    sizeClass: 'size-5',
    spinRate: 3.0,
    swayX: 10,
    waveY: 36,
    phase: 3.8,
    tone: 'brand',
    far: true,
  },
  {
    id: 'wand-low',
    icon: Wand2,
    posClass: 'left-[51%] top-[76%]',
    sizeClass: 'size-5',
    spinRate: -4.2,
    swayX: -12,
    waveY: 40,
    phase: 1.9,
    tone: 'amber',
    far: true,
  },
]

const TONE_CLASSES: Record<FloatingGlyph['tone'], string> = {
  brand: 'text-sky-500/22 dark:text-sky-300/26',
  sakura: 'text-pink-500/20 dark:text-pink-300/24',
  amber: 'text-amber-500/20 dark:text-amber-300/22',
}

export function IndexAmbientBackdrop({
  scrollY,
  scrollProgress,
  isReduced,
}: IndexAmbientBackdropProps) {
  const gridOffset = isReduced ? 0 : Math.min(scrollY * 0.06, 220)
  const p = scrollProgress

  const cyanOrbStyle = isReduced
    ? undefined
    : {
        transform: `translate3d(${(Math.sin(p * Math.PI * 1.4) * 140).toFixed(1)}px, ${(p * 240).toFixed(1)}px, 0) scale(${(1 + Math.sin(p * Math.PI) * 0.14).toFixed(3)})`,
      }

  const sakuraOrbStyle = isReduced
    ? undefined
    : {
        transform: `translate3d(${(-Math.sin(p * Math.PI * 1.2) * 150).toFixed(1)}px, ${(-p * 170 + Math.cos(p * Math.PI * 2) * 40).toFixed(1)}px, 0) scale(${(0.96 + Math.sin(p * Math.PI * 1.5) * 0.15).toFixed(3)})`,
      }

  const amberOrbStyle = isReduced
    ? undefined
    : {
        transform: `translate3d(${(Math.sin(p * Math.PI * 1.8) * 160).toFixed(1)}px, ${(-p * 180).toFixed(1)}px, 0) scale(${(0.92 + Math.cos(p * Math.PI) * 0.12).toFixed(3)})`,
      }

  const lowCyanOrbStyle = isReduced
    ? undefined
    : {
        transform: `translate3d(${(-Math.cos(p * Math.PI * 1.3) * 120).toFixed(1)}px, ${((1 - p) * 120 - 60).toFixed(1)}px, 0) scale(${(0.94 + p * 0.16).toFixed(3)})`,
      }

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <div
        className="home-dot-grid absolute -inset-y-56 inset-x-0"
        style={
          isReduced ? undefined : { transform: `translate3d(0, ${(-gridOffset).toFixed(1)}px, 0)` }
        }
      />

      <div
        className="home-orb home-orb-cyan absolute -top-28 -left-24 h-[520px] w-[620px] rounded-full"
        style={cyanOrbStyle}
      />
      <div
        className="home-orb home-orb-sakura absolute top-[14%] -right-24 h-[480px] w-[560px] rounded-full"
        style={sakuraOrbStyle}
      />
      <div
        className="home-orb home-orb-amber absolute top-[54%] left-[8%] h-[440px] w-[500px] rounded-full"
        style={amberOrbStyle}
      />
      <div
        className="home-orb home-orb-cyan-low absolute -bottom-32 right-[10%] h-[500px] w-[580px] rounded-full"
        style={lowCyanOrbStyle}
      />

      {FLOATING_GLYPHS.map((item) => {
        const Icon = item.icon
        const theta = p * Math.PI * 2.2 + item.phase
        const transform = isReduced
          ? undefined
          : `translate3d(${(Math.cos(theta * 0.85) * item.swayX).toFixed(1)}px, ${(Math.sin(theta) * item.waveY).toFixed(1)}px, 0) rotate(${((scrollY / 100) * item.spinRate).toFixed(1)}deg)`

        return (
          <div
            key={item.id}
            className={`absolute hidden sm:block will-change-transform ${item.posClass}`}
            style={transform ? { transform } : undefined}
          >
            <div
              className={`flex-center rounded-2xl border border-current/15 dark:border-current/20 bg-current/[0.03] dark:bg-current/[0.05] p-2.5 backdrop-blur-[1px] ${TONE_CLASSES[item.tone]} ${
                item.far ? 'blur-[0.5px] opacity-70' : 'opacity-100'
              }`}
            >
              <Icon
                className={item.sizeClass}
                strokeWidth={1.6}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
