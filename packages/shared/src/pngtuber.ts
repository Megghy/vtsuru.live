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
