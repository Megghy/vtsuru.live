export const VTSURU_SANDBOX_DTS = `
declare global {
  interface VtsuruSandboxTheme {
    isDark: boolean
    primaryColor: string
    accentColor: string
    bgColor: string
    fgColor: string
    cardBg: string
    borderColor: string
    mutedColor: string
    radius: string
    fontFamily: string
  }

  interface VtsuruContext {
    userId: number
    name: string
    title?: string
    avatarUrl?: string
    isLive?: boolean
    theme: VtsuruSandboxTheme
  }

  interface VtsuruSongItem {
    id: number
    name: string
    author?: string[]
    language?: string[]
    tags?: string[]
    remark?: string
    scPrice?: number
  }

  interface VtsuruSdk {
    getContext(): Promise<VtsuruContext>
    getSongs(params?: { keyword?: string; limit?: number }): Promise<VtsuruSongItem[]>
    getSongRequestState(): Promise<{ enabled: boolean; queueCount: number; current?: string }>
    getSchedule(): Promise<Array<{ day: string; title: string; time?: string }>>
    getCheckInRanking(params?: { limit?: number }): Promise<Array<{ name: string; days: number }>>
    getQuestions(params?: { limit?: number }): Promise<Array<{ id: number; content: string; answer?: string }>>
    getPointGoods(): Promise<Array<{ id: number; name: string; price: number }>>
    getVideoCollects(): Promise<Array<{ id: string; title: string; count: number }>>
    getAssetUrl(key: string): string | null
    requestSong(songName: string): Promise<void>
    openQuestionBox(preset?: string): Promise<void>
    navigate(path: string): Promise<void>
    copyText(text: string): Promise<void>
    toast(message: string, type?: 'info' | 'success' | 'warning' | 'error'): Promise<void>
    onThemeChange(listener: (theme: VtsuruSandboxTheme) => void): () => void
    reportHeight(height: number): void
  }

  interface Window {
    readonly vtsuru: VtsuruSdk
  }
}

export {}
`.trim()

export const DEFAULT_CUSTOM_TSX_TEMPLATE = `import React, { useEffect, useState } from 'react'

export default function CustomBlock() {
  const [name, setName] = useState('VTsuru 主播')
  const [songs, setSongs] = useState<Array<{ id: number; name: string }>>([])

  useEffect(() => {
    window.vtsuru.getContext().then((ctx) => {
      if (ctx?.name) setName(ctx.name)
    })
    window.vtsuru.getSongs({ limit: 5 }).then((list) => {
      if (Array.isArray(list)) setSongs(list)
    })
  }, [])

  return (
    <section className="custom-card">
      <h2>{name} 的精选舞台</h2>
      <p>通过 window.vtsuru 安全桥接读取实时歌单与日程数据。</p>
      <ul>
        {songs.map((song) => (
          <li key={song.id}>{song.name}</li>
        ))}
      </ul>
    </section>
  )
}
`
