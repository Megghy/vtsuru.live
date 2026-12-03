export interface WheelSegment {
  id: string
  label: string
  color: string
  weight: number
}

export const DEFAULT_WHEEL_SEGMENTS: readonly WheelSegment[] = [
  { id: '1', label: '再来一次', color: '#f43f5e', weight: 2 },
  { id: '2', label: '唱一首歌', color: '#3b82f6', weight: 3 },
  { id: '3', label: '猫耳佩戴 5 分钟', color: '#8b5cf6', weight: 2 },
  { id: '4', label: '表情包三连拍', color: '#10b981', weight: 2 },
  { id: '5', label: '真心话一题', color: '#f59e0b', weight: 2 },
  { id: '6', label: '水杯干杯', color: '#06b6d4', weight: 3 },
]

export interface WheelSpin {
  spinId: string
  targetIndex: number
  winnerLabel: string
  startAngleDeg?: number
  targetAngleDeg: number
  durationMs: number
  startedAt: number
}

export function readWheelSpin(value: unknown): WheelSpin | null {
  if (!value || typeof value !== 'object') return null
  const { spinId, targetIndex, winnerLabel, startAngleDeg, targetAngleDeg, durationMs, startedAt } =
    value as Partial<WheelSpin>
  if (
    typeof spinId !== 'string' ||
    !Number.isInteger(targetIndex) ||
    typeof winnerLabel !== 'string' ||
    typeof targetIndex !== 'number' ||
    typeof targetAngleDeg !== 'number' ||
    !Number.isFinite(targetAngleDeg) ||
    typeof durationMs !== 'number' ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0 ||
    typeof startedAt !== 'number' ||
    !Number.isFinite(startedAt)
  )
    return null
  return {
    spinId,
    targetIndex,
    winnerLabel,
    startAngleDeg: Number.isFinite(startAngleDeg) ? startAngleDeg : undefined,
    targetAngleDeg,
    durationMs,
    startedAt,
  }
}

export function wheelArcs(segments: readonly WheelSegment[], proportional: boolean) {
  const weights = segments.map(({ weight }) =>
    proportional ? Math.max(0.01, Number.isFinite(weight) ? weight : 0) : 1,
  )
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let end = 0
  return segments.map((segment, index) => {
    const start = end
    end = index === segments.length - 1 ? 360 : start + (weights[index]! / total) * 360
    return { ...segment, start, end, mid: (start + end) / 2 }
  })
}

export function drawWheel(
  segments: readonly WheelSegment[],
  proportional: boolean,
  currentAngle: number,
  random = Math.random,
) {
  const weighted = wheelArcs(segments, true)
  const sample = random() * 360
  const index = weighted.findIndex(({ end }) => sample < end)
  const sector = wheelArcs(segments, proportional)[index]
  if (!sector) return null

  const landing = sector.start + (sector.end - sector.start) * (0.2 + random() * 0.6)
  const delta = (((-landing - currentAngle) % 360) + 360) % 360
  return {
    targetIndex: index,
    winnerLabel: sector.label,
    startAngleDeg: currentAngle,
    targetAngleDeg: currentAngle + 2160 + delta,
  }
}
