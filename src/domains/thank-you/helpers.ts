export function getGuardBadgeTone(name: string): { bg: string; stroke: string; fill: string } {
  if (name.includes('总督')) {
    return { bg: '#FFF1E6', stroke: '#B94A2C', fill: '#D96B43' }
  }
  if (name.includes('提督')) {
    return { bg: '#F4ECFF', stroke: '#6E46B8', fill: '#8B62D6' }
  }
  return { bg: '#EBF4FF', stroke: '#2F6FB0', fill: '#4B8CD1' }
}

export function formatPeriodParts(startAt: number, endAt: number): {
  periodShort: string
  periodFull: string
  serialNumber: string
  generatedDateText: string
} {
  const pad = (n: number) => String(n).padStart(2, '0')
  const start = new Date(startAt || Date.now())
  const end = new Date(endAt || startAt || Date.now())
  const now = new Date()

  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate()

  const startDot = `${start.getFullYear()}.${pad(start.getMonth() + 1)}.${pad(start.getDate())}`
  const endDot = `${end.getFullYear()}.${pad(end.getMonth() + 1)}.${pad(end.getDate())}`
  const startSlash = `${pad(start.getMonth() + 1)}/${pad(start.getDate())}`
  const endSlash = `${pad(end.getMonth() + 1)}/${pad(end.getDate())}`

  const periodFull = sameDay ? startDot : `${startDot} 至 ${endDot}`
  const periodShort = sameDay ? startSlash : `${startSlash} - ${endSlash}`
  const serialNumber = `No. ${start.getFullYear()}${pad(start.getMonth() + 1)}${pad(start.getDate())}-${end.getFullYear()}${pad(end.getMonth() + 1)}${pad(end.getDate())}`
  const generatedDateText = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`

  return {
    periodShort,
    periodFull,
    serialNumber,
    generatedDateText,
  }
}

export function getInitialChar(name: string): string {
  const trimmed = name.trim()
  return trimmed ? Array.from(trimmed)[0] : '?'
}
