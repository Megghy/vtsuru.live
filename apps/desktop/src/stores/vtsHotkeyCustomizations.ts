export interface VtsHotkeyCustomization {
  hotkeyID: string
  pinned?: boolean
  group?: string
  color?: string
  iconDataUrl?: string
  displayName?: string
}

const imageDataPattern = /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+={0,2}$/i
const vtsHotkeyIconMaxBytes = 200 * 1024

export function vtsHotkeyIcon(dataUrl?: string) {
  if (
    dataUrl &&
    dataUrl.length <= Math.ceil(vtsHotkeyIconMaxBytes / 3) * 4 + 80 &&
    imageDataPattern.test(dataUrl)
  ) {
    return dataUrl
  }
}

export async function readVtsHotkeyIcon(file: File) {
  if (file.size > vtsHotkeyIconMaxBytes) throw new Error('图标文件不能超过 200 KB')
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => resolve(String(reader.result)), { once: true })
    reader.addEventListener('error', () => reject(reader.error), { once: true })
    reader.readAsDataURL(file)
  })
  const icon = vtsHotkeyIcon(url)
  if (!icon) throw new Error('请选择有效的图片文件')
  return icon
}
