export async function capturePng(node: HTMLElement, pixelRatio = 2): Promise<Blob> {
  const { snapdom } = await import('@zumer/snapdom')
  await document.fonts.ready
  return snapdom.toBlob(node, {
    backgroundColor: null,
    type: 'png',
    embedFonts: true,
    dpr: Math.max(window.devicePixelRatio, pixelRatio),
  })
}

export function downloadPng(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
