import { getDefaultApiClient, getDefaultAuthSession, unwrapOk, type APIRoot } from '@vtsuru/api'
import type { BiliRoomEmoticonsResult, LiveEmojiResponse } from '@vtsuru/api/generated'
import { useEffect, useState } from 'react'

import type { EmojiMap } from './message'

export function hasAuthToken(): boolean {
  return Boolean(getDefaultAuthSession().token)
}

export async function apiGet<T>(
  path: string,
  params?: Record<string, string | number | boolean | null | undefined>,
): Promise<T> {
  const res = await getDefaultApiClient().request<APIRoot<T>>(path, {
    method: 'GET',
    params,
  })
  return unwrapOk(res)
}

export async function apiPost<T>(
  path: string,
  body?: unknown,
  params?: Record<string, string | number | boolean | null | undefined>,
): Promise<T> {
  const res = await getDefaultApiClient().request<APIRoot<T>>(path, {
    method: 'POST',
    params,
    body,
  })
  return unwrapOk(res)
}

export async function translateText(text: string, targetLang = 'zh'): Promise<string> {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('待翻译文本为空')

  const globalObj = globalThis as unknown as {
    LanguageDetector?: {
      create: () => Promise<{ detect: (t: string) => Promise<Array<{ detectedLanguage: string }>> }>
    }
    Translator?: {
      create: (opts: {
        sourceLanguage: string
        targetLanguage: string
      }) => Promise<{ translate: (t: string) => Promise<string> }>
    }
  }

  if (globalObj.Translator && globalObj.LanguageDetector) {
    try {
      const detector = await globalObj.LanguageDetector.create()
      const detected = await detector.detect(trimmed)
      const sourceLanguage = detected[0]?.detectedLanguage
      if (sourceLanguage && sourceLanguage !== targetLang) {
        const translator = await globalObj.Translator.create({
          sourceLanguage,
          targetLanguage: targetLang,
        })
        return await translator.translate(trimmed)
      }
    } catch {
      // 浏览器内置翻译不可用时回退云端接口
    }
  }

  if (!hasAuthToken()) {
    throw new Error('当前未登录或处于演示模式，云端翻译暂不可用')
  }

  return apiPost<string>('/api/vtsuru/translate', { text: trimmed, targetLang })
}

const EMOJI_STORAGE_KEY = 'vtsuru:live-dashboard:emoji-cache'
const EMOJI_STALE_MS = 24 * 60 * 60 * 1000

interface CachedEmojiStore {
  updatedAt: number
  inline: EmojiMap
  plain: EmojiMap
}

function readCachedEmojis(): CachedEmojiStore | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(EMOJI_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as CachedEmojiStore
  } catch {
    return null
  }
}

function writeCachedEmojis(data: CachedEmojiStore): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(EMOJI_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // 忽略配额限制
  }
}

export function useLiveEmojis(roomId: number, isDemoMode: boolean): EmojiMap {
  const [globalEmojis, setGlobalEmojis] = useState<EmojiMap>(() => {
    const cached = readCachedEmojis()
    return cached ? { ...cached.plain, ...cached.inline } : {}
  })
  const [roomEmojis, setRoomEmojis] = useState<EmojiMap>({})

  useEffect(() => {
    if (isDemoMode || !hasAuthToken()) return
    const cached = readCachedEmojis()
    const isFresh = cached && Date.now() - cached.updatedAt < EMOJI_STALE_MS
    if (isFresh) return

    let active = true
    void (async () => {
      try {
        const data = await apiGet<LiveEmojiResponse>('/api/vtsuru/client/live-emoji')
        if (!active || !data) return
        const payload: CachedEmojiStore = {
          updatedAt: Date.now(),
          inline: data.inline ?? {},
          plain: data.plain ?? {},
        }
        writeCachedEmojis(payload)
        setGlobalEmojis({ ...payload.plain, ...payload.inline })
      } catch {
        // 忽略表情拉取失败
      }
    })()

    return () => {
      active = false
    }
  }, [isDemoMode])

  useEffect(() => {
    if (isDemoMode || !hasAuthToken() || !roomId || roomId <= 0) return
    let active = true
    void (async () => {
      try {
        const res = await apiGet<BiliRoomEmoticonsResult>('/api/bili/room-emoticons', { roomId })
        if (!active || !res?.room) return
        setRoomEmojis(res.room)
      } catch {
        // 忽略房间表情拉取失败
      }
    })()

    return () => {
      active = false
    }
  }, [isDemoMode, roomId])

  return { ...globalEmojis, ...roomEmojis }
}

export function getIsoWeekOrder(date: Date): { year: number; week: number } {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = temp.getUTCDay() || 7
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return { year: temp.getUTCFullYear(), week }
}
