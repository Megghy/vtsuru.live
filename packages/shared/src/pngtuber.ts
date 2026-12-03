export function normalizePngtuberSpeakingAnimation(value: string): string {
  switch (value) {
    case 'squash':
      return 'jelly'
    case 'wave':
      return 'float'
    default:
      return value
  }
}

export interface PngtuberAccessoryMotion {
  x: number
  y: number
  rotation: number
  scale: number
}

export function pngtuberAccessoryTransform({ x, y, rotation, scale }: PngtuberAccessoryMotion) {
  return `translate(${x}px, ${y}px) rotate(${rotation}deg) scale(${scale})`
}
