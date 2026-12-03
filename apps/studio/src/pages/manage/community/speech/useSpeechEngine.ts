import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchMimoCustomVoices } from '@vtsuru/api'
import type { ResponseMimoCustomVoice } from '@vtsuru/api/generated'
import { EventDataTypes, type EventModel } from '@vtsuru/api/generated'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  clearInterval as clearWorkerInterval,
  clearTimeout as clearWorkerTimeout,
  setInterval as setWorkerInterval,
  setTimeout as setWorkerTimeout,
} from 'worker-timers'

import { getUserConfig, setUserConfig } from '../../../../auth/account'
import { useAccount } from '../../../../auth/useAccount'
import {
  toBackendEventModel,
  type StudioDanmakuBridgeState,
} from '../../../../realtime/useStudioDanmakuBridge'
import { initLocalSpeech, stopLocalSpeech, synthesizeSpeechByProvider } from './providers'
import {
  getEventKey,
  insertSpaces,
  isJoinFansClubGift,
  renderSpeechTemplate,
  selectTemplate,
} from './templateEngine'
import {
  createDefaultSpeechSettings,
  normalizeSpeechSettings,
  type QueueItem,
  type RejectedRecord,
  type SpeechEventKey,
  type SpeechSettings,
  type SpokenRecord,
} from './types'

const LOCAL_STORAGE_KEY = 'vtsuru:speech:settings'

function readLocalSpeechSettings(): SpeechSettings | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
    if (!raw) return null
    return normalizeSpeechSettings(JSON.parse(raw))
  } catch {
    return null
  }
}

function writeLocalSpeechSettings(settings: SpeechSettings): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // 忽略浏览器存储限制
  }
}

function playNotificationChime(volume: number): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08)
    gain.gain.setValueAtTime(Math.max(0.01, Math.min(1, volume)) * 0.25, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.18)
    osc.onended = () => {
      void ctx.close().catch(() => {})
    }
  } catch {
    // 忽略音频上下文自动播放限制
  }
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export interface SpeechEngineState {
  settings: SpeechSettings
  isSettingsLoading: boolean
  isSaving: boolean
  canSpeech: boolean
  isPaused: boolean
  isSpeaking: boolean
  isApiLoading: boolean
  speakingText: string
  queue: QueueItem[]
  spokenHistory: SpokenRecord[]
  rejectedHistory: RejectedRecord[]
  totalSpokenCount: number
  mimoCustomVoices: ResponseMimoCustomVoice[]
  refreshMimoCustomVoices: () => Promise<void>
  updateSettings: (updater: (prev: SpeechSettings) => SpeechSettings) => void
  resetSettings: () => void
  toggleEnabled: () => void
  togglePaused: () => void
  skipCurrent: () => void
  clearQueue: () => void
  removeQueueItem: (id: string) => void
  moveQueueItem: (index: number, delta: -1 | 1) => void
  pinQueueItem: (index: number) => void
  forceSpeakQueueItem: (item: QueueItem) => void
  enqueueEvent: (data: EventModel) => void
  testSpeak: (text: string) => void
  mockEvent: (eventKey: SpeechEventKey) => void
  clearSpokenHistory: () => void
  clearRejectedHistory: () => void
}

export function useSpeechEngine(options: {
  bridge: StudioDanmakuBridgeState | null
  embeddedOpenLive?: boolean
}): SpeechEngineState {
  const { bridge, embeddedOpenLive = false } = options
  const { account, isDemoMode } = useAccount()
  const queryClient = useQueryClient()

  const useLocalOnly = isDemoMode || (embeddedOpenLive && !account)

  const settingsQuery = useQuery({
    queryKey: ['speech', 'settings', account?.id ?? 0, useLocalOnly],
    queryFn: async () => {
      if (useLocalOnly) {
        return readLocalSpeechSettings() ?? createDefaultSpeechSettings()
      }
      const raw = await getUserConfig('Speech', null)
      return raw
        ? normalizeSpeechSettings(raw)
        : (readLocalSpeechSettings() ?? createDefaultSpeechSettings())
    },
    staleTime: 60_000,
  })

  const mimoCustomQuery = useQuery({
    queryKey: ['speech', 'mimo-custom-voices', account?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode || !account) return []
      try {
        return await fetchMimoCustomVoices()
      } catch {
        return []
      }
    },
    staleTime: 60_000,
  })

  const [draftSettings, setDraftSettings] = useState<SpeechSettings | null>(null)
  const settings = useMemo(
    () => draftSettings ?? settingsQuery.data ?? createDefaultSpeechSettings(),
    [draftSettings, settingsQuery.data],
  )

  const [isSaving, setIsSaving] = useState(false)
  const [canSpeech, setCanSpeech] = useState(true)
  const [isPaused, setIsPaused] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isApiLoading, setIsApiLoading] = useState(false)
  const [speakingText, setSpeakingText] = useState('')
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [spokenHistory, setSpokenHistory] = useState<SpokenRecord[]>([])
  const [rejectedHistory, setRejectedHistory] = useState<RejectedRecord[]>([])
  const [totalSpokenCount, setTotalSpokenCount] = useState(0)

  const settingsRef = useRef(settings)
  const canSpeechRef = useRef(canSpeech)
  const isPausedRef = useRef(isPaused)
  const isSpeakingRef = useRef(isSpeaking)
  const queueRef = useRef(queue)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const blobUrlRef = useRef<string | null>(null)
  const giftTimerRef = useRef<number | null>(null)
  const saveTimerRef = useRef<number | null>(null)
  const antiSpamMapRef = useRef<Map<string, number>>(new Map())
  const recentTextsRef = useRef<string[]>([])
  const broadcastIndexRef = useRef(0)
  const playbackGenRef = useRef(0)
  const mimoVoicesRef = useRef<ResponseMimoCustomVoice[]>(mimoCustomQuery.data ?? [])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => {
    canSpeechRef.current = canSpeech
  }, [canSpeech])

  useEffect(() => {
    isPausedRef.current = isPaused
  }, [isPaused])

  useEffect(() => {
    isSpeakingRef.current = isSpeaking
  }, [isSpeaking])

  useEffect(() => {
    queueRef.current = queue
  }, [queue])

  useEffect(() => {
    mimoVoicesRef.current = mimoCustomQuery.data ?? []
  }, [mimoCustomQuery.data])

  useEffect(() => {
    void initLocalSpeech()
  }, [])

  const persistSettings = useCallback(
    (next: SpeechSettings) => {
      writeLocalSpeechSettings(next)
      if (useLocalOnly) {
        queryClient.setQueryData(['speech', 'settings', account?.id ?? 0, useLocalOnly], next)
        return
      }
      if (saveTimerRef.current !== null) {
        clearWorkerTimeout(saveTimerRef.current)
      }
      saveTimerRef.current = setWorkerTimeout(() => {
        saveTimerRef.current = null
        setIsSaving(true)
        void setUserConfig('Speech', next)
          .then(() => {
            queryClient.setQueryData(['speech', 'settings', account?.id ?? 0, useLocalOnly], next)
          })
          .catch((err) => {
            toast.error(err instanceof Error ? err.message : '保存读弹幕设置失败')
          })
          .finally(() => {
            setIsSaving(false)
          })
      }, 600)
    },
    [account?.id, queryClient, useLocalOnly],
  )

  const updateSettings = useCallback(
    (updater: (prev: SpeechSettings) => SpeechSettings) => {
      setDraftSettings((prev) => {
        const base = prev ?? settingsRef.current
        const next = updater(base)
        settingsRef.current = next
        persistSettings(next)
        return next
      })
    },
    [persistSettings],
  )

  const resetSettings = useCallback(() => {
    const fresh = createDefaultSpeechSettings()
    setDraftSettings(fresh)
    settingsRef.current = fresh
    persistSettings(fresh)
    toast.success('已恢复默认设置')
  }, [persistSettings])

  const pushRejected = useCallback((uname: string, reason: string, preview: string) => {
    setRejectedHistory((prev) => [
      { id: createId(), uname, reason, preview, timestamp: Date.now() },
      ...prev.slice(0, 99),
    ])
  }, [])

  const stopAudioElement = useCallback(() => {
    playbackGenRef.current += 1
    stopLocalSpeech()
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current.onplay = null
      audioRef.current.src = ''
      audioRef.current = null
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current)
      blobUrlRef.current = null
    }
  }, [])

  const playUrlOrBlob = useCallback(
    (source: string, isBlobUrl: boolean, gen: number) =>
      new Promise<void>((resolve, reject) => {
        const curSettings = settingsRef.current
        const audio = new Audio(source)
        audio.volume = curSettings.speechInfo.volume ?? 1
        audioRef.current = audio

        const sinkCapable = audio as HTMLAudioElement & {
          setSinkId?: (id: string) => Promise<void>
        }
        if (
          curSettings.outputDeviceId &&
          curSettings.outputDeviceId !== 'default' &&
          typeof sinkCapable.setSinkId === 'function'
        ) {
          void sinkCapable.setSinkId(curSettings.outputDeviceId).catch(() => {})
        }

        const cleanup = () => {
          audio.onended = null
          audio.onerror = null
          audio.onplay = null
          if (audioRef.current === audio) audioRef.current = null
          if (isBlobUrl && blobUrlRef.current === source) {
            URL.revokeObjectURL(source)
            blobUrlRef.current = null
          }
        }

        audio.onplay = () => {
          if (playbackGenRef.current === gen) {
            setIsApiLoading(false)
          }
        }
        audio.onended = () => {
          cleanup()
          resolve()
        }
        audio.onerror = () => {
          cleanup()
          reject(new Error('音频播放失败'))
        }

        void audio.play().catch((err) => {
          cleanup()
          reject(err instanceof Error ? err : new Error('音频无法自动播放，请检查浏览器权限'))
        })
      }),
    [],
  )

  const speakText = useCallback(
    async (
      text: string,
      meta: { uname: string; eventKey: SpeechEventKey | 'test' | 'broadcast' },
    ) => {
      const cleanText = insertSpaces(text)
      if (!cleanText) return

      const curSettings = settingsRef.current
      if (
        curSettings.notificationSound.enabled &&
        meta.eventKey !== 'test' &&
        curSettings.notificationSound.events.includes(meta.eventKey)
      ) {
        playNotificationChime(curSettings.notificationSound.volume)
      }

      const gen = ++playbackGenRef.current
      setIsSpeaking(true)
      isSpeakingRef.current = true
      setSpeakingText(cleanText)
      setIsApiLoading(curSettings.provider !== 'local')

      try {
        const result = await synthesizeSpeechByProvider({
          text: cleanText,
          settings: curSettings,
          accountToken: account?.token,
          mimoCustomVoices: mimoVoicesRef.current,
        })

        if (playbackGenRef.current !== gen) return

        if (result.kind === 'url') {
          await playUrlOrBlob(result.url, false, gen)
        } else if (result.kind === 'blob') {
          const objectUrl = URL.createObjectURL(result.blob)
          blobUrlRef.current = objectUrl
          await playUrlOrBlob(objectUrl, true, gen)
        }

        if (playbackGenRef.current === gen) {
          setTotalSpokenCount((c) => c + 1)
          setSpokenHistory((prev) => [
            {
              id: createId(),
              text: cleanText,
              uname: meta.uname,
              eventKey: meta.eventKey,
              timestamp: Date.now(),
            },
            ...prev.slice(0, 99),
          ])
        }
      } catch (err) {
        if (playbackGenRef.current === gen) {
          const msg = err instanceof Error ? err.message : '语音播报失败'
          toast.error(msg)
          pushRejected(meta.uname, `播放异常: ${msg}`, cleanText)
        }
      } finally {
        if (playbackGenRef.current === gen) {
          setIsApiLoading(false)
          setIsSpeaking(false)
          isSpeakingRef.current = false
          setSpeakingText('')
        }
      }
    },
    [account, playUrlOrBlob, pushRejected],
  )

  const processNextRef = useRef<() => void>(() => {})

  const processNext = useCallback(() => {
    if (!canSpeechRef.current || isPausedRef.current || isSpeakingRef.current) return
    const curQueue = queueRef.current
    if (curQueue.length === 0) return

    const curSettings = settingsRef.current
    const combineDelayMs = (curSettings.combineGiftDelay ?? 0) * 1000
    const now = Date.now()

    const eligibleIndex = curQueue.findIndex((item) => {
      if (item.data.type === EventDataTypes.Gift && combineDelayMs > 0) {
        return now - item.updateAt >= combineDelayMs
      }
      return true
    })

    if (eligibleIndex === -1) return
    const nextItem = curQueue[eligibleIndex]
    if (!nextItem) return
    const remaining = curQueue.filter((_, i) => i !== eligibleIndex)
    queueRef.current = remaining
    setQueue(remaining)

    const evKey = nextItem.eventKey ?? getEventKey(nextItem.data.type) ?? 'message'
    const tpl = selectTemplate(curSettings.templates[evKey], nextItem.data)
    if (!tpl) {
      setTimeout(() => processNextRef.current(), 0)
      return
    }
    const rendered = renderSpeechTemplate(tpl, nextItem.data, curSettings)
    if (!rendered) {
      setTimeout(() => processNextRef.current(), 0)
      return
    }

    if (curSettings.deduplicateIdentical) {
      if (recentTextsRef.current.includes(rendered)) {
        pushRejected(nextItem.data.uname, '重复文本去重', rendered)
        setTimeout(() => processNextRef.current(), 0)
        return
      }
      recentTextsRef.current = [rendered, ...recentTextsRef.current.slice(0, 19)]
    }

    void speakText(rendered, { uname: nextItem.data.uname, eventKey: evKey }).finally(() => {
      if (canSpeechRef.current && !isPausedRef.current) {
        processNextRef.current()
      }
    })
  }, [pushRejected, speakText])

  useEffect(() => {
    processNextRef.current = processNext
  }, [processNext])

  const enqueueEvent = useCallback(
    (data: EventModel) => {
      if (!canSpeechRef.current) return
      const curSettings = settingsRef.current
      const isOpenLiveSource = embeddedOpenLive || Boolean(bridge)
      const eventKey: SpeechEventKey | null = isJoinFansClubGift(data, isOpenLiveSource)
        ? 'joinFansClub'
        : getEventKey(data.type)

      if (!eventKey || !curSettings.enabledEvents[eventKey]) return

      const tpl = selectTemplate(curSettings.templates[eventKey], data)
      if (!tpl) return

      const unameLower = (data.uname ?? '').trim().toLowerCase()
      if (
        unameLower &&
        curSettings.blacklistUsers.some((u) => u.trim().toLowerCase() === unameLower)
      ) {
        pushRejected(data.uname, '命中屏蔽用户', data.msg || '')
        return
      }

      const rawMsg = (data.msg ?? '').toLowerCase()
      if (
        rawMsg &&
        curSettings.blacklistKeywords.some(
          (kw) => kw.trim() && rawMsg.includes(kw.trim().toLowerCase()),
        )
      ) {
        pushRejected(data.uname, '命中屏蔽关键词', data.msg || '')
        return
      }

      if (curSettings.antiSpamInterval > 0 && unameLower) {
        const lastAt = antiSpamMapRef.current.get(unameLower) ?? 0
        const now = Date.now()
        if (now - lastAt < curSettings.antiSpamInterval * 1000) {
          pushRejected(data.uname, `防刷屏间隔 (${curSettings.antiSpamInterval}s)`, data.msg || '')
          return
        }
        antiSpamMapRef.current.set(unameLower, now)
      }

      setQueue((prev) => {
        const next = [...prev]
        const combineDelay = curSettings.combineGiftDelay ?? 0
        if (eventKey === 'gift' && combineDelay > 0) {
          const existingIdx = next.findIndex(
            (item) =>
              item.eventKey === 'gift' &&
              item.data.uname === data.uname &&
              item.data.msg === data.msg &&
              Date.now() - item.updateAt < combineDelay * 1000,
          )
          if (existingIdx !== -1) {
            const target = next[existingIdx]
            if (target) {
              next[existingIdx] = {
                ...target,
                updateAt: Date.now(),
                combineCount: (target.combineCount ?? 1) + 1,
                data: {
                  ...target.data,
                  num: (target.data.num ?? 0) + (data.num ?? 0),
                  price: (target.data.price ?? 0) + (data.price ?? 0),
                },
              }
              queueRef.current = next
              return next
            }
          }
        }

        const maxSize = Math.max(1, curSettings.maxQueueSize || 50)
        if (next.length >= maxSize) {
          if (curSettings.queueFullStrategy === 'reject-new') {
            pushRejected(data.uname, '队列已满拒收', data.msg || '')
            return prev
          }
          next.shift()
        }

        const newItem: QueueItem = {
          id: createId(),
          updateAt: Date.now(),
          eventKey,
          data,
        }

        const isPriority = curSettings.priorityEvents.includes(eventKey)
        if (isPriority) {
          let insertIdx = 0
          while (
            insertIdx < next.length &&
            curSettings.priorityEvents.includes(next[insertIdx]?.eventKey ?? '')
          ) {
            insertIdx += 1
          }
          next.splice(insertIdx, 0, newItem)
        } else {
          next.push(newItem)
        }

        queueRef.current = next
        return next
      })

      setTimeout(() => processNextRef.current(), 0)
    },
    [bridge, embeddedOpenLive, pushRejected],
  )

  // 订阅直播弹幕桥事件
  useEffect(() => {
    if (!bridge) return
    return bridge.onEvent((rawEvent) => {
      enqueueEvent(toBackendEventModel(rawEvent))
    })
  }, [bridge, enqueueEvent])

  // 礼物合并定时器检查
  useEffect(() => {
    if ((settings.combineGiftDelay ?? 0) <= 0) return
    giftTimerRef.current = setWorkerInterval(() => {
      if (queueRef.current.length > 0 && !isSpeakingRef.current && !isPausedRef.current) {
        processNextRef.current()
      }
    }, 500)
    return () => {
      if (giftTimerRef.current !== null) {
        clearWorkerInterval(giftTimerRef.current)
        giftTimerRef.current = null
      }
    }
  }, [settings.combineGiftDelay])

  // 定时播报定时器
  useEffect(() => {
    const { enabled, intervalMinutes, texts } = settings.timedBroadcast
    const validTexts = texts.map((t) => t.trim()).filter(Boolean)
    if (!enabled || validTexts.length === 0) return
    const ms = Math.max(1, intervalMinutes) * 60_000
    const timer = setWorkerInterval(() => {
      if (!canSpeechRef.current || isPausedRef.current) return
      const idx = broadcastIndexRef.current % validTexts.length
      broadcastIndexRef.current = idx + 1
      const line = validTexts[idx]
      if (!line) return
      if (!isSpeakingRef.current) {
        void speakText(line, { uname: '定时播报', eventKey: 'broadcast' }).finally(() => {
          processNextRef.current()
        })
      }
    }, ms)
    return () => clearWorkerInterval(timer)
  }, [settings.timedBroadcast, speakText])

  const skipCurrent = useCallback(() => {
    stopAudioElement()
    setIsSpeaking(false)
    isSpeakingRef.current = false
    setIsApiLoading(false)
    setSpeakingText('')
    setTimeout(() => processNextRef.current(), 50)
  }, [stopAudioElement])

  const togglePaused = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev
      isPausedRef.current = next
      if (next) {
        stopAudioElement()
        setIsSpeaking(false)
        isSpeakingRef.current = false
        setIsApiLoading(false)
        setSpeakingText('')
      } else {
        setTimeout(() => processNextRef.current(), 50)
      }
      return next
    })
  }, [stopAudioElement])

  const toggleEnabled = useCallback(() => {
    setCanSpeech((prev) => {
      const next = !prev
      canSpeechRef.current = next
      if (!next) {
        stopAudioElement()
        setIsSpeaking(false)
        isSpeakingRef.current = false
        setIsApiLoading(false)
        setSpeakingText('')
      } else {
        setTimeout(() => processNextRef.current(), 50)
      }
      return next
    })
  }, [stopAudioElement])

  const clearQueue = useCallback(() => {
    queueRef.current = []
    setQueue([])
  }, [])

  // 全局快捷键 Ctrl+Space / Ctrl+N / Ctrl+Q
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      if (!e.ctrlKey && !e.metaKey) return
      if (e.code === 'Space') {
        e.preventDefault()
        togglePaused()
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        skipCurrent()
      } else if (e.key.toLowerCase() === 'q') {
        e.preventDefault()
        clearQueue()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clearQueue, skipCurrent, togglePaused])

  // 组件卸载清理
  useEffect(() => {
    return () => {
      stopAudioElement()
      if (saveTimerRef.current !== null) clearWorkerTimeout(saveTimerRef.current)
      if (giftTimerRef.current !== null) clearWorkerInterval(giftTimerRef.current)
    }
  }, [stopAudioElement])

  const removeQueueItem = useCallback((id: string) => {
    setQueue((prev) => {
      const next = prev.filter((item) => item.id !== id)
      queueRef.current = next
      return next
    })
  }, [])

  const moveQueueItem = useCallback((index: number, delta: -1 | 1) => {
    setQueue((prev) => {
      const target = index + delta
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      if (moved) next.splice(target, 0, moved)
      queueRef.current = next
      return next
    })
  }, [])

  const pinQueueItem = useCallback((index: number) => {
    setQueue((prev) => {
      if (index <= 0 || index >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      if (moved) next.unshift(moved)
      queueRef.current = next
      return next
    })
  }, [])

  const forceSpeakQueueItem = useCallback(
    (item: QueueItem) => {
      setQueue((prev) => {
        const next = prev.filter((q) => q.id !== item.id)
        queueRef.current = next
        return next
      })
      stopAudioElement()
      const curSettings = settingsRef.current
      const evKey = item.eventKey ?? getEventKey(item.data.type) ?? 'message'
      const tpl = selectTemplate(curSettings.templates[evKey], item.data)
      if (!tpl) return
      const rendered = renderSpeechTemplate(tpl, item.data, curSettings)
      if (!rendered) return
      void speakText(rendered, { uname: item.data.uname, eventKey: evKey }).finally(() => {
        processNextRef.current()
      })
    },
    [speakText, stopAudioElement],
  )

  const testSpeak = useCallback(
    (text: string) => {
      const trimmed = text.trim()
      if (!trimmed) {
        toast.warning('请输入测试文本')
        return
      }
      stopAudioElement()
      void speakText(trimmed, { uname: '试听测试', eventKey: 'test' }).finally(() => {
        if (canSpeechRef.current && !isPausedRef.current) {
          processNextRef.current()
        }
      })
    },
    [speakText, stopAudioElement],
  )

  const mockEvent = useCallback(
    (eventKey: SpeechEventKey) => {
      const base: EventModel = {
        id: Date.now(),
        type: EventDataTypes.Message,
        uname: '测试观众A',
        uface: '',
        open_id: 'mock-open-id',
        uid: 10086,
        msg: '主播今天状态超棒，加油！',
        num: 1,
        price: 0,
        time: Date.now(),
        fans_medal_level: 12,
        fans_medal_name: '小海星',
        fans_medal_wearing_status: true,
        guard_level: 0,
        emoji: null,
      }
      if (eventKey === 'gift') {
        base.type = EventDataTypes.Gift
        base.msg = '小花花'
        base.num = 5
        base.price = 5
      } else if (eventKey === 'joinFansClub') {
        base.type = EventDataTypes.Gift
        base.msg = '粉丝团灯牌'
        base.num = 1
        base.price = 0.1
        base.fans_medal_level = 1
      } else if (eventKey === 'sc') {
        base.type = EventDataTypes.SC
        base.msg = '这是一条测试醒目留言，请查收！'
        base.price = 30
      } else if (eventKey === 'guard') {
        base.type = EventDataTypes.Guard
        base.msg = '舰长'
        base.num = 1
        base.price = 138
        base.guard_level = 3
      } else if (eventKey === 'enter') {
        base.type = EventDataTypes.Enter
        base.msg = ''
      } else if (eventKey === 'follow') {
        base.type = EventDataTypes.Follow
        base.msg = ''
      }
      enqueueEvent(base)
      toast.success('已派发模拟事件到播报队列')
    },
    [enqueueEvent],
  )

  return {
    settings,
    isSettingsLoading: settingsQuery.isLoading,
    isSaving,
    canSpeech,
    isPaused,
    isSpeaking,
    isApiLoading,
    speakingText,
    queue,
    spokenHistory,
    rejectedHistory,
    totalSpokenCount,
    mimoCustomVoices: mimoCustomQuery.data ?? [],
    refreshMimoCustomVoices: async () => {
      await mimoCustomQuery.refetch()
    },
    updateSettings,
    resetSettings,
    toggleEnabled,
    togglePaused,
    skipCurrent,
    clearQueue,
    removeQueueItem,
    moveQueueItem,
    pinQueueItem,
    forceSpeakQueueItem,
    enqueueEvent,
    testSpeak,
    mockEvent,
    clearSpokenHistory: () => setSpokenHistory([]),
    clearRejectedHistory: () => setRejectedHistory([]),
  }
}
