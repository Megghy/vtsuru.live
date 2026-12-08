<script setup lang="ts">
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
} from 'lucide-vue-next'
import type { Component } from 'vue'
import { computed } from 'vue'

const props = defineProps<{
  scrollY: number
  scrollProgress: number
  isReduced: boolean
}>()

interface FloatingGlyph {
  id: string
  icon: Component
  left: string
  top: string
  sizeClass: string
  rotate: number
  /** 随滚动的旋转角速度（deg / 100px），正反交错 */
  spinRate: number
  /** 随滚动的水平摆幅 */
  swayX: number
  /** 随滚动的垂直波幅与相位 */
  waveY: number
  phase: number
  tone: 'brand' | 'sakura' | 'amber'
  far?: boolean
  floatDuration: string
  floatDelay: string
}

// 避开中心正文区，分布在左右边缘与上下呼吸带，随滚动产生连续平滑的轨迹、角旋转与景深
const glyphs: readonly FloatingGlyph[] = [
  {
    id: 'spark-tl',
    icon: Sparkles,
    left: '5%',
    top: '13%',
    sizeClass: 'size-7',
    rotate: -14,
    spinRate: 4.5,
    swayX: 18,
    waveY: 64,
    phase: 0.2,
    tone: 'brand',
    floatDuration: '7.5s',
    floatDelay: '0s',
  },
  {
    id: 'music-tr',
    icon: Music2,
    left: '91%',
    top: '16%',
    sizeClass: 'size-8',
    rotate: 12,
    spinRate: -5.2,
    swayX: -22,
    waveY: 76,
    phase: 1.4,
    tone: 'sakura',
    floatDuration: '8.2s',
    floatDelay: '-2.1s',
  },
  {
    id: 'star-mid-l',
    icon: Star,
    left: '3.5%',
    top: '38%',
    sizeClass: 'size-6',
    rotate: 18,
    spinRate: 6.0,
    swayX: 14,
    waveY: 48,
    phase: 2.3,
    tone: 'amber',
    far: true,
    floatDuration: '9.4s',
    floatDelay: '-1.3s',
  },
  {
    id: 'danmu-mid-r',
    icon: MessageSquareText,
    left: '93%',
    top: '40%',
    sizeClass: 'size-7',
    rotate: -10,
    spinRate: -3.8,
    swayX: -20,
    waveY: 68,
    phase: 3.1,
    tone: 'brand',
    floatDuration: '7.8s',
    floatDelay: '-3.2s',
  },
  {
    id: 'mic-l',
    icon: Mic,
    left: '7%',
    top: '60%',
    sizeClass: 'size-7',
    rotate: -18,
    spinRate: 4.8,
    swayX: 24,
    waveY: 82,
    phase: 4.2,
    tone: 'sakura',
    floatDuration: '8.8s',
    floatDelay: '-0.8s',
  },
  {
    id: 'gamepad-r',
    icon: Gamepad2,
    left: '89%',
    top: '62%',
    sizeClass: 'size-8',
    rotate: 15,
    spinRate: -5.5,
    swayX: -16,
    waveY: 56,
    phase: 5.0,
    tone: 'amber',
    far: true,
    floatDuration: '9.6s',
    floatDelay: '-4.0s',
  },
  {
    id: 'heart-bl',
    icon: Heart,
    left: '4.5%',
    top: '82%',
    sizeClass: 'size-6',
    rotate: -12,
    spinRate: 5.0,
    swayX: 16,
    waveY: 72,
    phase: 0.9,
    tone: 'sakura',
    floatDuration: '7.2s',
    floatDelay: '-2.6s',
  },
  {
    id: 'clapper-br',
    icon: Clapperboard,
    left: '92%',
    top: '83%',
    sizeClass: 'size-7',
    rotate: 10,
    spinRate: -4.2,
    swayX: -18,
    waveY: 60,
    phase: 2.7,
    tone: 'brand',
    floatDuration: '8.5s',
    floatDelay: '-1.7s',
  },
  {
    id: 'radio-center-top',
    icon: Radio,
    left: '47%',
    top: '9%',
    sizeClass: 'size-6',
    rotate: 8,
    spinRate: 3.2,
    swayX: 12,
    waveY: 40,
    phase: 3.8,
    tone: 'brand',
    far: true,
    floatDuration: '10.2s',
    floatDelay: '-3.5s',
  },
  {
    id: 'wand-center-low',
    icon: Wand2,
    left: '51%',
    top: '76%',
    sizeClass: 'size-6',
    rotate: -16,
    spinRate: -4.6,
    swayX: -14,
    waveY: 46,
    phase: 1.9,
    tone: 'amber',
    far: true,
    floatDuration: '9.0s',
    floatDelay: '-0.5s',
  },
]

// 四团柔和氛围光晕随整页 scrollProgress 做弧线流转与缩放
const cyanOrbStyle = computed(() => {
  if (props.isReduced) return undefined
  const p = props.scrollProgress
  const x = Math.sin(p * Math.PI * 1.4) * 170
  const y = p * 300
  const scale = 1 + Math.sin(p * Math.PI) * 0.16
  return { transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})` }
})

const sakuraOrbStyle = computed(() => {
  if (props.isReduced) return undefined
  const p = props.scrollProgress
  const x = -Math.sin(p * Math.PI * 1.2) * 190
  const y = -p * 210 + Math.cos(p * Math.PI * 2) * 55
  const scale = 0.95 + Math.sin(p * Math.PI * 1.5) * 0.18
  return { transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})` }
})

const amberOrbStyle = computed(() => {
  if (props.isReduced) return undefined
  const p = props.scrollProgress
  const x = Math.sin(p * Math.PI * 1.8) * 200
  const y = -p * 220
  const scale = 0.92 + Math.cos(p * Math.PI) * 0.14
  return { transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})` }
})

const lowCyanOrbStyle = computed(() => {
  if (props.isReduced) return undefined
  const p = props.scrollProgress
  const x = -Math.cos(p * Math.PI * 1.3) * 150
  const y = (1 - p) * 160 - 80
  const scale = 0.94 + p * 0.2
  return { transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})` }
})

// 外层大轨道随滚动顺时针旋转并上移，内层星点轨道反向公转
const outerOrbitStyle = computed(() => {
  if (props.isReduced) return undefined
  const deg = props.scrollProgress * 160
  const y = Math.min(props.scrollY * 0.06, 220)
  return {
    transform: `translate3d(0, ${(-y).toFixed(1)}px, 0) rotate(${deg.toFixed(2)}deg)`,
  }
})

const innerOrbitStyle = computed(() => {
  if (props.isReduced) return undefined
  const deg = -props.scrollProgress * 220
  return {
    transform: `rotate(${deg.toFixed(2)}deg)`,
    transformOrigin: '380px 380px',
  }
})

const lowerArcStyle = computed(() => {
  if (props.isReduced) return undefined
  const deg = -props.scrollProgress * 120
  const y = (1 - props.scrollProgress) * 90
  return {
    transform: `translate3d(0, ${y.toFixed(1)}px, 0) rotate(${deg.toFixed(2)}deg)`,
  }
})

function getGlyphTransform(item: FloatingGlyph) {
  if (props.isReduced) return undefined
  const theta = props.scrollProgress * Math.PI * 2.2 + item.phase
  const y = Math.sin(theta) * item.waveY
  const x = Math.cos(theta * 0.85) * item.swayX
  const deg = (props.scrollY / 100) * item.spinRate
  return `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${deg.toFixed(1)}deg)`
}

const toneClasses: Record<FloatingGlyph['tone'], string> = {
  brand: 'text-sky-500/24 dark:text-sky-300/28',
  sakura: 'text-pink-500/22 dark:text-pink-300/25',
  amber: 'text-amber-500/22 dark:text-amber-300/24',
}
</script>

<template>
  <div
    class="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    aria-hidden="true"
  >
    <!-- 1. 随滚动流转的三色暖调氛围光晕（天青 / 樱粉 / 暖灯琥珀） -->
    <div
      class="ambient-orb ambient-orb--cyan absolute -top-36 -left-28 h-[600px] w-[700px] rounded-full"
      :style="cyanOrbStyle"
    />
    <div
      class="ambient-orb ambient-orb--sakura absolute top-[10%] -right-28 h-[560px] w-[640px] rounded-full"
      :style="sakuraOrbStyle"
    />
    <div
      class="ambient-orb ambient-orb--amber absolute top-[48%] left-[4%] h-[520px] w-[580px] rounded-full"
      :style="amberOrbStyle"
    />
    <div
      class="ambient-orb ambient-orb--cyan-low absolute -bottom-36 right-[8%] h-[560px] w-[640px] rounded-full"
      :style="lowCyanOrbStyle"
    />

    <!-- 2. 右上角超大尺度同心虚线轨道（随滚动双向公转） -->
    <svg
      class="hidden lg:block absolute -top-44 -right-44 size-[780px] text-foreground/[0.12] dark:text-foreground/[0.15] will-change-transform"
      :style="outerOrbitStyle"
      viewBox="0 0 760 760"
      fill="none"
    >
      <circle
        cx="380"
        cy="380"
        r="350"
        stroke="currentColor"
        stroke-width="1"
        stroke-dasharray="3 9"
      />
      <circle
        cx="380"
        cy="380"
        r="260"
        stroke="currentColor"
        stroke-width="1"
        stroke-dasharray="2 8"
      />
      <circle
        cx="380"
        cy="380"
        r="170"
        stroke="currentColor"
        stroke-width="1"
        stroke-dasharray="2 7"
      />
      <g :style="innerOrbitStyle">
        <ellipse
          cx="380"
          cy="380"
          rx="320"
          ry="118"
          transform="rotate(-24 380 380)"
          stroke="currentColor"
          stroke-width="1.2"
          opacity="0.85"
        />
        <circle
          cx="96"
          cy="506"
          r="6"
          class="fill-brand/75"
        />
        <circle
          cx="634"
          cy="266"
          r="5"
          class="fill-pink-400/80"
        />
      </g>
    </svg>

    <!-- 3. 左下角呼应弧线（随滚动反向慢转） -->
    <svg
      class="hidden lg:block absolute -bottom-56 -left-52 size-[620px] text-foreground/[0.09] dark:text-foreground/[0.12] will-change-transform"
      :style="lowerArcStyle"
      viewBox="0 0 620 620"
      fill="none"
    >
      <circle
        cx="310"
        cy="310"
        r="280"
        stroke="currentColor"
        stroke-width="1"
        stroke-dasharray="4 10"
      />
      <circle
        cx="310"
        cy="310"
        r="195"
        stroke="currentColor"
        stroke-width="1"
        stroke-dasharray="2 8"
      />
      <circle
        cx="590"
        cy="310"
        r="5"
        class="fill-amber-400/75"
      />
    </svg>

    <!-- 4. 轻二次元创作者矢量轮廓漂浮层（随滚动波浪轨迹 + 角旋转） -->
    <div
      v-for="item in glyphs"
      :key="item.id"
      class="absolute hidden sm:block will-change-transform"
      :style="{
        left: item.left,
        top: item.top,
        transform: getGlyphTransform(item),
      }"
    >
      <div
        class="glyph-bob flex items-center justify-center rounded-2xl border border-current/15 dark:border-current/22 bg-current/[0.03] dark:bg-current/[0.05] p-2.5 backdrop-blur-[1px]"
        :class="[
          toneClasses[item.tone],
          item.far ? 'blur-[0.6px] opacity-75' : 'opacity-100',
          { 'glyph-bob--static': isReduced },
        ]"
        :style="{
          '--glyph-rotate': `${item.rotate}deg`,
          '--glyph-duration': item.floatDuration,
          '--glyph-delay': item.floatDelay,
        }"
      >
        <component
          :is="item.icon"
          :class="item.sizeClass"
          :stroke-width="1.6"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.ambient-orb {
  filter: blur(128px);
  will-change: transform;
}

html.dark .ambient-orb {
  filter: blur(118px);
}

.ambient-orb--cyan {
  background: radial-gradient(circle, rgba(35, 173, 229, 0.22) 0%, rgba(35, 173, 229, 0) 72%);
}

.ambient-orb--sakura {
  background: radial-gradient(circle, rgba(244, 114, 182, 0.21) 0%, rgba(244, 114, 182, 0) 72%);
}

.ambient-orb--amber {
  background: radial-gradient(circle, rgba(251, 191, 36, 0.16) 0%, rgba(251, 191, 36, 0) 72%);
}

.ambient-orb--cyan-low {
  background: radial-gradient(circle, rgba(56, 189, 248, 0.18) 0%, rgba(56, 189, 248, 0) 72%);
}

html.dark .ambient-orb--cyan {
  background: radial-gradient(circle, rgba(56, 189, 248, 0.26) 0%, rgba(56, 189, 248, 0) 72%);
}

html.dark .ambient-orb--sakura {
  background: radial-gradient(circle, rgba(244, 114, 182, 0.24) 0%, rgba(244, 114, 182, 0) 72%);
}

html.dark .ambient-orb--amber {
  background: radial-gradient(circle, rgba(251, 191, 36, 0.18) 0%, rgba(251, 191, 36, 0) 72%);
}

html.dark .ambient-orb--cyan-low {
  background: radial-gradient(circle, rgba(56, 189, 248, 0.22) 0%, rgba(56, 189, 248, 0) 72%);
}

@keyframes glyph-float {
  0%,
  100% {
    transform: rotate(var(--glyph-rotate, 0deg)) translateY(0);
  }
  50% {
    transform: rotate(calc(var(--glyph-rotate, 0deg) + 4deg)) translateY(-10px);
  }
}

.glyph-bob {
  animation: glyph-float var(--glyph-duration, 8s) ease-in-out var(--glyph-delay, 0s) infinite;
}

.glyph-bob--static {
  animation: none;
  transform: rotate(var(--glyph-rotate, 0deg));
}

@media (prefers-reduced-motion: reduce) {
  .glyph-bob {
    animation: none;
  }
}
</style>
