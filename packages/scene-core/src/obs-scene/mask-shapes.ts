export type ObsLayerMaskShape =
  | 'none'
  | 'circle'
  | 'squircle'
  | 'diamond'
  | 'hexagon'
  | 'star'
  | 'heart'
  | 'arch'
  | 'chamfer'
  | 'parallelogram'

const MASK_SHAPES = new Set<ObsLayerMaskShape>([
  'none',
  'circle',
  'squircle',
  'diamond',
  'hexagon',
  'star',
  'heart',
  'arch',
  'chamfer',
  'parallelogram',
])

export function normalizeMaskShape(raw: unknown): ObsLayerMaskShape {
  return typeof raw === 'string' && MASK_SHAPES.has(raw as ObsLayerMaskShape)
    ? (raw as ObsLayerMaskShape)
    : 'none'
}

export function getMaskClipPath(shape?: ObsLayerMaskShape): string | undefined {
  switch (shape) {
    case 'circle':
      return 'circle(50% at 50% 50%)'
    case 'squircle':
      return 'inset(0 round 26%)'
    case 'diamond':
      return 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'
    case 'hexagon':
      return 'polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0% 50%)'
    case 'star':
      return 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)'
    case 'heart':
      return 'polygon(50% 92%, 10% 52%, 4% 32%, 15% 12%, 34% 10%, 50% 26%, 66% 10%, 85% 12%, 96% 32%, 90% 52%)'
    case 'arch':
      return 'inset(0 round 50% 50% 0 0)'
    case 'chamfer':
      return 'polygon(12% 0%, 88% 0%, 100% 12%, 100% 88%, 88% 100%, 12% 100%, 0% 88%, 0% 12%)'
    case 'parallelogram':
      return 'polygon(12% 0%, 100% 0%, 88% 100%, 0% 100%)'
    default:
      return undefined
  }
}
