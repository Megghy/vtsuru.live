<script setup lang="ts">
import { ref } from 'vue'

import type { GamepadHudFrame, StickHudProjection } from './gamepad3dTypes'

interface Props {
  showTriggerHud: boolean
  showStickArc: boolean
  triggerLabels: [string, string]
  bumperLabels: [string, string]
}

defineProps<Props>()

const leftTrigFillRef = ref<HTMLElement | null>(null)
const leftTrigPctRef = ref<HTMLElement | null>(null)
const leftTrigBoxRef = ref<HTMLElement | null>(null)
const leftBumperPillRef = ref<HTMLElement | null>(null)

const rightTrigFillRef = ref<HTMLElement | null>(null)
const rightTrigPctRef = ref<HTMLElement | null>(null)
const rightTrigBoxRef = ref<HTMLElement | null>(null)
const rightBumperPillRef = ref<HTMLElement | null>(null)

const leftStickGroupRef = ref<SVGGElement | null>(null)
const leftStickArcRef = ref<SVGPathElement | null>(null)
const leftStickDotRef = ref<SVGCircleElement | null>(null)
const leftStickRingRef = ref<SVGCircleElement | null>(null)

const rightStickGroupRef = ref<SVGGElement | null>(null)
const rightStickArcRef = ref<SVGPathElement | null>(null)
const rightStickDotRef = ref<SVGCircleElement | null>(null)
const rightStickRingRef = ref<SVGCircleElement | null>(null)

function buildArcPath(cx: number, cy: number, r: number, angleRad: number, halfSpanRad: number): string {
  const a1 = angleRad - halfSpanRad
  const a2 = angleRad + halfSpanRad
  const x1 = cx + Math.cos(a1) * r
  const y1 = cy + Math.sin(a1) * r
  const x2 = cx + Math.cos(a2) * r
  const y2 = cy + Math.sin(a2) * r
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

function updateStickIndicator(
  proj: StickHudProjection,
  accent: string,
  groupEl: SVGGElement | null,
  arcEl: SVGPathElement | null,
  dotEl: SVGCircleElement | null,
  ringEl: SVGCircleElement | null,
) {
  if (!groupEl || !arcEl || !dotEl || !ringEl) return
  const mag = Math.min(1, Math.hypot(proj.x, proj.y))
  const cx = proj.screenX * 1000
  const cy = proj.screenY * 625
  const r = Math.max(36, proj.radiusRatio * 625 * 1.18)

  ringEl.setAttribute('cx', cx.toFixed(1))
  ringEl.setAttribute('cy', cy.toFixed(1))
  ringEl.setAttribute('r', r.toFixed(1))
  ringEl.setAttribute('stroke', proj.pressed ? accent : 'rgba(148, 163, 184, 0.28)')
  ringEl.setAttribute('stroke-width', proj.pressed ? '2.8' : '1.4')

  if (mag < 0.04) {
    arcEl.style.opacity = '0'
    dotEl.style.opacity = '0'
    groupEl.style.opacity = proj.pressed ? '0.95' : '0.35'
    return
  }

  groupEl.style.opacity = '1'
  const angle = Math.atan2(proj.y, proj.x)
  const halfSpan = 0.28 + mag * 0.42
  arcEl.setAttribute('d', buildArcPath(cx, cy, r, angle, halfSpan))
  arcEl.setAttribute('stroke', accent)
  arcEl.style.opacity = String(Math.min(1, 0.35 + mag * 0.65))

  const dotX = cx + Math.cos(angle) * r
  const dotY = cy + Math.sin(angle) * r
  dotEl.setAttribute('cx', dotX.toFixed(1))
  dotEl.setAttribute('cy', dotY.toFixed(1))
  dotEl.setAttribute('fill', accent)
  dotEl.style.opacity = String(Math.min(1, 0.5 + mag * 0.5))
}

function applyFrame(frame: GamepadHudFrame) {
  const triggerBorder = `color-mix(in srgb, ${frame.triggerColor} 55%, transparent)`

  // 左侧扳机与肩键 HUD
  if (leftTrigFillRef.value && leftTrigPctRef.value && leftTrigBoxRef.value) {
    const pct = Math.round(frame.leftTrigger * 100)
    leftTrigFillRef.value.style.width = `${pct}%`
    leftTrigFillRef.value.style.backgroundColor = frame.triggerColor
    leftTrigPctRef.value.textContent = `${pct}%`
    leftTrigBoxRef.value.style.borderColor = pct > 3 ? triggerBorder : 'rgba(148, 163, 184, 0.22)'
    leftTrigBoxRef.value.style.opacity = pct > 3 || frame.leftBumper ? '1' : '0.72'
  }
  if (leftBumperPillRef.value) {
    leftBumperPillRef.value.style.backgroundColor = frame.leftBumper ? frame.accentColor : 'rgba(15, 23, 42, 0.68)'
    leftBumperPillRef.value.style.color = frame.leftBumper ? '#ffffff' : 'rgba(203, 213, 225, 0.85)'
    leftBumperPillRef.value.style.borderColor = frame.leftBumper ? frame.accentColor : 'rgba(148, 163, 184, 0.24)'
  }

  // 右侧扳机与肩键 HUD
  if (rightTrigFillRef.value && rightTrigPctRef.value && rightTrigBoxRef.value) {
    const pct = Math.round(frame.rightTrigger * 100)
    rightTrigFillRef.value.style.width = `${pct}%`
    rightTrigFillRef.value.style.backgroundColor = frame.triggerColor
    rightTrigPctRef.value.textContent = `${pct}%`
    rightTrigBoxRef.value.style.borderColor = pct > 3 ? triggerBorder : 'rgba(148, 163, 184, 0.22)'
    rightTrigBoxRef.value.style.opacity = pct > 3 || frame.rightBumper ? '1' : '0.72'
  }
  if (rightBumperPillRef.value) {
    rightBumperPillRef.value.style.backgroundColor = frame.rightBumper ? frame.accentColor : 'rgba(15, 23, 42, 0.68)'
    rightBumperPillRef.value.style.color = frame.rightBumper ? '#ffffff' : 'rgba(203, 213, 225, 0.85)'
    rightBumperPillRef.value.style.borderColor = frame.rightBumper ? frame.accentColor : 'rgba(148, 163, 184, 0.24)'
  }

  // 双摇杆方向光弧（直接投影贴合 3D 摇杆坐标）
  updateStickIndicator(
    frame.leftStick,
    frame.accentColor,
    leftStickGroupRef.value,
    leftStickArcRef.value,
    leftStickDotRef.value,
    leftStickRingRef.value,
  )
  updateStickIndicator(
    frame.rightStick,
    frame.accentColor,
    rightStickGroupRef.value,
    rightStickArcRef.value,
    rightStickDotRef.value,
    rightStickRingRef.value,
  )
}

defineExpose({ applyFrame })
</script>

<template>
  <div class="gp-hud-layer">
    <!-- 顶部肩键与压感扳机进度 HUD -->
    <div
      v-if="showTriggerHud"
      class="gp-trigger-hud-bar"
    >
      <div class="gp-shoulder-cluster">
        <div
          ref="leftTrigBoxRef"
          class="gp-trig-pill"
        >
          <span class="gp-trig-label">{{ triggerLabels[0] }}</span>
          <div class="gp-trig-track">
            <div
              ref="leftTrigFillRef"
              class="gp-trig-fill"
            />
          </div>
          <span
            ref="leftTrigPctRef"
            class="gp-trig-pct"
          >
            0%
          </span>
        </div>
        <div
          ref="leftBumperPillRef"
          class="gp-bumper-pill"
        >
          {{ bumperLabels[0] }}
        </div>
      </div>

      <div class="gp-shoulder-cluster gp-shoulder-cluster-right">
        <div
          ref="rightBumperPillRef"
          class="gp-bumper-pill"
        >
          {{ bumperLabels[1] }}
        </div>
        <div
          ref="rightTrigBoxRef"
          class="gp-trig-pill"
        >
          <span
            ref="rightTrigPctRef"
            class="gp-trig-pct"
          >
            0%
          </span>
          <div class="gp-trig-track gp-trig-track-rtl">
            <div
              ref="rightTrigFillRef"
              class="gp-trig-fill"
            />
          </div>
          <span class="gp-trig-label">{{ triggerLabels[1] }}</span>
        </div>
      </div>
    </div>

    <!-- 摇杆外圈方向光弧叠加层 -->
    <svg
      v-if="showStickArc"
      class="gp-stick-arc-svg"
      viewBox="0 0 1000 625"
      preserveAspectRatio="none"
    >
      <g
        ref="leftStickGroupRef"
        style="opacity: 0.35"
      >
        <circle
          ref="leftStickRingRef"
          cx="350"
          cy="350"
          r="54"
          fill="none"
          stroke="rgba(148, 163, 184, 0.28)"
          stroke-width="1.4"
          stroke-dasharray="4 4"
        />
        <path
          ref="leftStickArcRef"
          fill="none"
          stroke="#38bdf8"
          stroke-width="4"
          stroke-linecap="round"
          style="opacity: 0"
        />
        <circle
          ref="leftStickDotRef"
          r="4.2"
          fill="#38bdf8"
          style="opacity: 0"
        />
      </g>

      <g
        ref="rightStickGroupRef"
        style="opacity: 0.35"
      >
        <circle
          ref="rightStickRingRef"
          cx="650"
          cy="350"
          r="54"
          fill="none"
          stroke="rgba(148, 163, 184, 0.28)"
          stroke-width="1.4"
          stroke-dasharray="4 4"
        />
        <path
          ref="rightStickArcRef"
          fill="none"
          stroke="#38bdf8"
          stroke-width="4"
          stroke-linecap="round"
          style="opacity: 0"
        />
        <circle
          ref="rightStickDotRef"
          r="4.2"
          fill="#38bdf8"
          style="opacity: 0"
        />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.gp-hud-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.gp-trigger-hud-bar {
  position: absolute;
  top: 4%;
  left: 50%;
  transform: translateX(-50%);
  width: min(86%, 560px);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.gp-shoulder-cluster {
  display: flex;
  align-items: center;
  gap: 6px;
}

.gp-trig-pill {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 4px 9px;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.74);
  border: 1px solid rgba(148, 163, 184, 0.22);
  color: #e2e8f0;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  backdrop-filter: blur(6px);
  opacity: 0.72;
}

.gp-trig-label {
  letter-spacing: 0.04em;
  color: #cbd5e1;
  min-width: 18px;
  text-align: center;
}

.gp-trig-track {
  width: 68px;
  height: 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.22);
  overflow: hidden;
  display: flex;
}

.gp-trig-track-rtl {
  justify-content: flex-end;
}

.gp-trig-fill {
  width: 0%;
  height: 100%;
  border-radius: 999px;
  background: #f43f5e;
}

.gp-trig-pct {
  min-width: 30px;
  text-align: right;
  font-size: 11px;
  color: #f8fafc;
}

.gp-bumper-pill {
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.68);
  border: 1px solid rgba(148, 163, 184, 0.24);
  color: rgba(203, 213, 225, 0.85);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.03em;
  backdrop-filter: blur(6px);
}

.gp-stick-arc-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>
