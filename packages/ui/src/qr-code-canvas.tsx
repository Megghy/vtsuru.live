import { useEffect, useState } from 'react'

import { Spin } from './feedback'

export interface QrCodeCanvasProps {
  value: string
  size?: number
  className?: string
  alt?: string
}

export function QrCodeCanvas({ value, size = 160, className, alt = '二维码' }: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string>('')

  useEffect(() => {
    let active = true
    const text = value.trim()
    if (!text) return

    void import('qrcode')
      .then((QRCode) =>
        QRCode.toDataURL(text, {
          width: Math.min(512, Math.max(80, size)),
          margin: 1,
          errorCorrectionLevel: 'M',
        }),
      )
      .then((url) => {
        if (active) setDataUrl(url)
      })
      .catch(() => {
        if (active) setDataUrl('')
      })

    return () => {
      active = false
    }
  }, [value, size])

  if (!value.trim()) return null

  if (!dataUrl) {
    return (
      <div
        className="flex-center rounded-md border border-border bg-muted/40"
        style={{ width: size, height: size }}
      >
        <Spin />
      </div>
    )
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      className={className ?? 'rounded-md border border-border bg-white p-1.5'}
    />
  )
}
