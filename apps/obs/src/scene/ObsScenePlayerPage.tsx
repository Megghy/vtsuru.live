import { getDefaultApiClient } from '@vtsuru/api'
import { normalizeSceneDocument, type ObsSceneDocument } from '@vtsuru/scene-core/obs-scene'
import { OverlaySurface, Spin } from '@vtsuru/ui/lite'
import { AlertCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import { useObsRealtimeSync } from '../hooks/use-obs-realtime'
import {
  asRecord,
  parseBoolParam,
  parseStrParam,
  readBool,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'
import { SceneRenderer } from './SceneRenderer'

export interface ObsScenePlayerPageProps {
  params: URLSearchParams
}

/**
 * 含 OBS 原生源夹心层与全局顶层的内置演示场景文档，便于实测 slot=0 / slot=1 / slot=global 与全量模式。
 */
const DEMO_SCENE_DOCUMENT: ObsSceneDocument = {
  version: 1,
  canvas: {
    width: 1920,
    height: 1080,
  },
  activeSceneId: 'scene-main',
  globalLayerIds: ['layer-global-hud'],
  sceneOrder: ['scene-main'],
  scenes: {
    'scene-main': {
      id: 'scene-main',
      name: '主直播间（演示）',
      transition: 'fade',
      layerIds: [
        'layer-bg-frame',
        'layer-bg-bokeh',
        'layer-obs-vts',
        'layer-fg-title',
        'layer-fg-clock',
        'layer-fg-marquee',
        'layer-fg-sparkles',
      ],
    },
  },
  layers: {
    'layer-bg-frame': {
      id: 'layer-bg-frame',
      name: '底层背景框 (slot=0)',
      type: 'shape',
      x: 40,
      y: 40,
      width: 1840,
      height: 1000,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 24,
      shape: {
        fill: 'rgba(15, 23, 42, 0.36)',
        borderColor: 'rgba(56, 189, 248, 0.32)',
        borderWidth: 2,
        backdropBlur: 4,
      },
    },
    'layer-bg-bokeh': {
      id: 'layer-bg-bokeh',
      name: '背景光斑 VFX (slot=0)',
      type: 'vfx',
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      rotation: 0,
      opacity: 0.7,
      visible: true,
      locked: false,
      vfx: {
        mode: 'preset',
        blendMode: 'screen',
        preset: {
          id: 'bokeh',
          intensity: 0.65,
          speed: 0.8,
          density: 0.8,
          size: 1.2,
          color1: '#38bdf8',
          color2: '#a78bfa',
          angle: 15,
          backdropBlur: 0,
          backdropBrightness: 100,
          backdropContrast: 100,
          backdropSaturate: 100,
          backdropHueRotate: 0,
          backdropGrayscale: 0,
          backdropSepia: 0,
        },
        shader: {
          templateId: '',
          fragmentCode: '',
          speed: 1,
          intensity: 0.8,
          color1: '#38bdf8',
          color2: '#a78bfa',
          params: [0.5, 0.5, 0.5, 0.5],
        },
        media: {
          url: '',
          format: 'auto',
          alphaMode: 'native',
          keyColor: '#000000',
          keyThreshold: 0.15,
          keySmoothness: 0.12,
          objectFit: 'cover',
          loop: true,
          muted: true,
          playbackRate: 1,
          tintColor: '#ffffff',
          tintStrength: 0,
        },
      },
    },
    'layer-obs-vts': {
      id: 'layer-obs-vts',
      name: 'VTube Studio 原生源夹心层',
      type: 'obs-source',
      x: 560,
      y: 120,
      width: 800,
      height: 920,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      obsSource: {
        role: 'vts',
        sourceName: 'VTube Studio',
        controller: { type: 'none' },
      },
    },
    'layer-fg-title': {
      id: 'layer-fg-title',
      name: '顶层标题 (slot=1)',
      type: 'text',
      x: 72,
      y: 72,
      width: 520,
      height: 76,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 12,
      text: {
        content: 'VTsuru OBS 场景播放器 · 演示模式',
        fontFamily: '',
        fontSize: 28,
        fontWeight: 700,
        color: '#f8fafc',
        align: 'left',
        lineHeight: 1.3,
        strokeWidth: 0,
        strokeColor: '#000000',
        shadow: '0 2px 10px rgba(2, 6, 23, 0.7)',
        backgroundColor: 'rgba(15, 23, 42, 0.68)',
        padding: 16,
      },
    },
    'layer-fg-clock': {
      id: 'layer-fg-clock',
      name: '时钟挂件 (slot=1)',
      type: 'vtsuru-widget',
      x: 1520,
      y: 72,
      width: 340,
      height: 120,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      widget: {
        componentId: 'clock',
        configMode: 'shared',
        channelId: 'default',
        scaleMode: 'fit',
      },
    },
    'layer-fg-marquee': {
      id: 'layer-fg-marquee',
      name: '底部公告跑马灯 (slot=1)',
      type: 'marquee',
      x: 72,
      y: 968,
      width: 1776,
      height: 52,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 12,
      marquee: {
        mode: 'text',
        direction: 'left',
        speed: 64,
        gap: 36,
        items: [
          '支持 slot=0 / slot=1 / slot=global 多槽位切片合成',
          'OBS 原生源自动透明避让，支持 14 种 VFX 预设与 Shadertoy',
          '全局置顶图层独立渲染于 zIndex >= 1000',
        ],
        separator: '·',
        fontFamily: '',
        fontSize: 18,
        fontWeight: 600,
        color: '#e2e8f0',
        strokeWidth: 0,
        strokeColor: '#000000',
        shadow: '',
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        padding: 12,
        images: [],
        imageHeight: 36,
        imageRadius: 6,
      },
    },
    'layer-fg-sparkles': {
      id: 'layer-fg-sparkles',
      name: '前景星光 VFX (slot=1)',
      type: 'vfx',
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      rotation: 0,
      opacity: 0.75,
      visible: true,
      locked: false,
      vfx: {
        mode: 'preset',
        blendMode: 'screen',
        preset: {
          id: 'sparkles',
          intensity: 0.7,
          speed: 1,
          density: 0.7,
          size: 1,
          color1: '#fde68a',
          color2: '#7dd3fc',
          angle: 0,
          backdropBlur: 0,
          backdropBrightness: 100,
          backdropContrast: 100,
          backdropSaturate: 100,
          backdropHueRotate: 0,
          backdropGrayscale: 0,
          backdropSepia: 0,
        },
        shader: {
          templateId: '',
          fragmentCode: '',
          speed: 1,
          intensity: 0.8,
          color1: '#fde68a',
          color2: '#7dd3fc',
          params: [0.5, 0.5, 0.5, 0.5],
        },
        media: {
          url: '',
          format: 'auto',
          alphaMode: 'native',
          keyColor: '#000000',
          keyThreshold: 0.15,
          keySmoothness: 0.12,
          objectFit: 'cover',
          loop: true,
          muted: true,
          playbackRate: 1,
          tintColor: '#ffffff',
          tintStrength: 0,
        },
      },
    },
    'layer-global-hud': {
      id: 'layer-global-hud',
      name: '全局状态栏 (slot=global)',
      type: 'vtsuru-widget',
      x: 72,
      y: 164,
      width: 320,
      height: 64,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      widget: {
        componentId: 'live-hud',
        configMode: 'shared',
        channelId: 'default',
        scaleMode: 'fit',
      },
    },
  },
}

interface ParsedSceneSnapshot {
  ownerUserId?: number
  activeSceneId?: string
  publishedHash?: string
  changed: boolean
  doc: ObsSceneDocument | null
}

function parsePublicSceneSnapshot(raw: unknown): ParsedSceneSnapshot | null {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  if (!rec) return null

  const ownerUserId = readNum(rec, ['ownerUserId', 'userId'], 0) || undefined
  const activeSceneId = readStr(rec, ['activeSceneId']) || undefined
  const publishedHash = readStr(rec, ['publishedHash', 'hash']) || undefined
  const changed = readBool(rec, ['changed'], true)

  let doc: ObsSceneDocument | null = null
  const rawData = rec.data ?? rec.document ?? rec.sceneDocument
  if (typeof rawData === 'string' && rawData.trim()) {
    try {
      doc = normalizeSceneDocument(JSON.parse(rawData))
    } catch {
      doc = null
    }
  } else if (rawData && typeof rawData === 'object') {
    doc = normalizeSceneDocument(rawData)
  } else if ('scenes' in rec && 'layers' in rec) {
    doc = normalizeSceneDocument(rec)
  }

  return { ownerUserId, activeSceneId, publishedHash, changed, doc }
}

function useViewportSize(): { width: number; height: number } {
  const [size, setSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1920,
    height: typeof window !== 'undefined' ? window.innerHeight : 1080,
  }))

  useEffect(() => {
    const onResize = () => {
      setSize({ width: window.innerWidth, height: window.innerHeight })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return size
}

export default function ObsScenePlayerPage({ params }: ObsScenePlayerPageProps) {
  const shareKey = parseStrParam(params, 'key').toLowerCase()
  const authToken = parseStrParam(params, 'token')
  const slot = parseStrParam(params, 'slot') || undefined
  const demoMode = parseBoolParam(params, 'demo', false)

  const [doc, setDoc] = useState<ObsSceneDocument | null>(() =>
    demoMode ? DEMO_SCENE_DOCUMENT : null,
  )
  const [activeSceneId, setActiveSceneId] = useState<string>(() =>
    demoMode ? DEMO_SCENE_DOCUMENT.activeSceneId : '',
  )
  const [ownerUserId, setOwnerUserId] = useState<number | undefined>(undefined)
  const [layerVisibilityOverride, setLayerVisibilityOverride] = useState<Record<string, boolean>>(
    {},
  )
  const [loadError, setLoadError] = useState<string>('')
  const publishedHashRef = useRef<string>('')
  const hasDocRef = useRef<boolean>(demoMode)

  const applySnapshot = (raw: unknown) => {
    const snap = parsePublicSceneSnapshot(raw)
    if (!snap) return
    if (snap.ownerUserId) setOwnerUserId(snap.ownerUserId)
    if (snap.publishedHash) publishedHashRef.current = snap.publishedHash
    if (snap.activeSceneId) setActiveSceneId(snap.activeSceneId)

    if (snap.changed && snap.doc) {
      hasDocRef.current = true
      setDoc(snap.doc)
      setActiveSceneId((prev) => snap.activeSceneId || prev || snap.doc!.activeSceneId)
      setLayerVisibilityOverride({})
      setLoadError('')
    }
  }

  const fetchScene = async (signal?: AbortSignal) => {
    if (!shareKey || demoMode) return
    try {
      const query: Record<string, string> = {}
      if (publishedHashRef.current && hasDocRef.current) {
        query.hash = publishedHashRef.current
      }
      const res = await getDefaultApiClient().request<unknown>(
        `/api/obs-scene/public/${encodeURIComponent(shareKey)}`,
        {
          params: query,
          signal,
        },
      )
      applySnapshot(res)
    } catch (err) {
      if (!hasDocRef.current && !signal?.aborted) {
        setLoadError(err instanceof Error ? err.message : '加载场景失败')
      }
    }
  }

  useObsRealtimeSync({
    topic: !demoMode && shareKey ? `obs:scene:${shareKey}` : null,
    enabled: !demoMode && Boolean(shareKey),
    pollIntervalMs: 15_000,
    connectedRefreshMs: 0,
    onSync: (signal) => fetchScene(signal),
    onEvent: (payload, eventName) => {
      const ev = eventName.trim().toLowerCase()
      const rec = asRecord(payload)

      if (ev === 'scenesnapshot' || ev === 'scenepublished') {
        applySnapshot(payload)
        return
      }

      if (ev === 'activescenechanged') {
        const nextId = readStr(rec, ['activeSceneId', 'sceneId'])
        if (nextId) setActiveSceneId(nextId)
        return
      }

      if (ev === 'layerpatch') {
        const layerId = readStr(rec, ['layerId', 'id'])
        if (layerId && typeof rec?.visible === 'boolean') {
          setLayerVisibilityOverride((prev) => ({
            ...prev,
            [layerId]: rec.visible as boolean,
          }))
        }
        return
      }

      // Generic fallback snapshot
      applySnapshot(payload)
    },
  })

  const viewport = useViewportSize()

  if (!shareKey && !demoMode) {
    return (
      <ObsMissingParam
        moduleName="OBS 场景播放器"
        requiredParams={['key']}
        exampleQuery="/obs/scene?key=YOUR_SCENE_KEY&slot=0"
        demoHref="/obs/scene?demo=1"
      />
    )
  }

  if (!doc) {
    return (
      <div className="flex h-full w-full items-center justify-center p-4">
        {loadError ? (
          <OverlaySurface
            overlayStyle="classic"
            padding="md"
            className="flex items-center gap-2 text-xs text-rose-300"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </OverlaySurface>
        ) : (
          <OverlaySurface
            overlayStyle="classic"
            padding="sm"
          >
            <Spin label="正在加载场景…" />
          </OverlaySurface>
        )}
      </div>
    )
  }

  const canvasW = Math.max(1, doc.canvas.width)
  const canvasH = Math.max(1, doc.canvas.height)
  const scale = Math.min(viewport.width / canvasW, viewport.height / canvasH)

  return (
    <div className="relative h-full w-full overflow-hidden bg-transparent">
      <div
        className="absolute left-1/2 top-1/2 origin-center will-change-transform"
        style={{
          width: canvasW,
          height: canvasH,
          transform: `translate3d(-50%, -50%, 0) scale(${scale})`,
        }}
      >
        <SceneRenderer
          doc={doc}
          activeSceneId={activeSceneId || doc.activeSceneId}
          slot={slot}
          layerVisibilityOverride={layerVisibilityOverride}
          ownerUserId={ownerUserId}
          authToken={authToken || undefined}
          demoMode={demoMode}
          mode="live"
        />
      </div>
    </div>
  )
}
