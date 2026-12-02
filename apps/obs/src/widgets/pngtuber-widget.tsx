import { getDefaultRealtimeBus } from '@vtsuru/api'
import { isSafeHttpUrl } from '@vtsuru/shared'
import { Badge, Card, CardContent, CardHeader, CardTitle, cn } from '@vtsuru/ui/lite'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import { PngTuberCollabWidget } from './pngtuber-collab-widget'
import type { ObsWidgetRenderProps } from './widget-types'

interface PngtuberAccessorySpec {
  id: string
  name: string
  image: string
  x: number
  y: number
  scale: number
  rotation: number
  visible: 'always' | 'speaking' | 'idle'
  front: boolean
}

interface PngtuberExpressionSpec {
  id: string
  name: string
  idleImage: string
  speakingImage: string
  idleBlinkImage: string
  speakingBlinkImage: string
  shoutImage: string
  speakingAnimation: string
  idleAnimation: string
  playback: 'continue' | 'restart' | 'once'
  accessories: PngtuberAccessorySpec[]
}

export interface NormalizedPngtuberConfig {
  expressions: PngtuberExpressionSpec[]
  defaultExpressionId: string
  awayExpressionId: string
  threshold: number
  closeThreshold: number
  shoutThreshold: number
  attackDelay: number
  releaseDelay: number
  gain: number
  noiseSuppression: boolean
  inputMode: 'microphone' | 'controller' | 'client' | 'obs'
  speakingAnimation: string
  idleAnimation: string
  intensity: 'subtle' | 'normal' | 'energetic'
  motionMode: 'loop' | 'onset' | 'volume'
  scale: number
  flipH: boolean
  idleDim: boolean
  showGlow: boolean
  glowColor: string
  shadow: boolean
  blinkEnabled: boolean
  blinkMin: number
  blinkMax: number
  blinkDuration: number
  canvasWidth: number
  canvasHeight: number
  padding: number
  transitionMs: number
  pixelated: boolean
}

function isImgAllowed(url: string): boolean {
  if (!url) return false
  if (/^(data|blob):/i.test(url)) return true
  return isSafeHttpUrl(url)
}

export function normalizePngtuberConfig(raw: Record<string, unknown>): NormalizedPngtuberConfig {
  const rawExprs = readArray(raw, ['expressions'])
  const expressions: PngtuberExpressionSpec[] =
    rawExprs.length > 0
      ? rawExprs.map((entry, idx) => {
          const r = asRecord(entry)
          const rawAccs = readArray(r, ['accessories'])
          const accs: PngtuberAccessorySpec[] = rawAccs
            .map((a, aIdx) => {
              const ar = asRecord(a)
              const img = readStr(ar, ['image'])
              const visRaw = readStr(ar, ['visible'], 'always')
              const visible: PngtuberAccessorySpec['visible'] =
                visRaw === 'speaking' || visRaw === 'idle' ? visRaw : 'always'
              return {
                id: readStr(ar, ['id'], `acc-${aIdx}`),
                name: readStr(ar, ['name'], '配件'),
                image: isImgAllowed(img) ? img : '',
                x: readNum(ar, ['x'], 0),
                y: readNum(ar, ['y'], 0),
                scale: Math.max(0.05, readNum(ar, ['scale'], 1)),
                rotation: readNum(ar, ['rotation'], 0),
                visible,
                front: ar?.front !== false,
              }
            })
            .filter((a) => Boolean(a.image))

          const idle = readStr(r, ['idleImage', 'idleUrl'])
          const speak = readStr(r, ['speakingImage', 'talkImage', 'talkingUrl', 'openImage'])
          const idleBlink = readStr(r, ['idleBlinkImage'])
          const speakBlink = readStr(r, ['speakingBlinkImage'])
          const shout = readStr(r, ['shoutImage'])
          const pbRaw = readStr(r, ['playback'], 'continue')
          const playback: PngtuberExpressionSpec['playback'] =
            pbRaw === 'restart' || pbRaw === 'once' ? pbRaw : 'continue'

          return {
            id: readStr(r, ['id'], idx === 0 ? 'default' : `expr-${idx}`),
            name: readStr(r, ['name'], '默认'),
            idleImage: isImgAllowed(idle) ? idle : '',
            speakingImage: isImgAllowed(speak) ? speak : '',
            idleBlinkImage: isImgAllowed(idleBlink) ? idleBlink : '',
            speakingBlinkImage: isImgAllowed(speakBlink) ? speakBlink : '',
            shoutImage: isImgAllowed(shout) ? shout : '',
            speakingAnimation: readStr(r, ['speakingAnimation'], ''),
            idleAnimation: readStr(r, ['idleAnimation'], ''),
            playback,
            accessories: accs,
          }
        })
      : [
          {
            id: 'default',
            name: '默认',
            idleImage: readStr(raw, ['idleImage', 'idleUrl']),
            speakingImage: readStr(raw, ['speakingImage', 'talkImage', 'talkingUrl', 'openImage']),
            idleBlinkImage: readStr(raw, ['idleBlinkImage']),
            speakingBlinkImage: readStr(raw, ['speakingBlinkImage']),
            shoutImage: readStr(raw, ['shoutImage']),
            speakingAnimation: '',
            idleAnimation: '',
            playback: 'continue',
            accessories: [],
          },
        ]

  const thresholdRaw = readNum(raw, ['threshold'], 15)
  const threshold = thresholdRaw > 0 && thresholdRaw <= 1 ? thresholdRaw * 100 : thresholdRaw
  const closeThreshold = Math.min(threshold, readNum(raw, ['closeThreshold'], 10))
  const shoutThreshold = Math.max(threshold, readNum(raw, ['shoutThreshold'], 75))
  const inputRaw = readStr(raw, ['inputMode'], 'microphone')
  const inputMode: NormalizedPngtuberConfig['inputMode'] =
    inputRaw === 'controller' || inputRaw === 'client' || inputRaw === 'obs'
      ? inputRaw
      : 'microphone'
  const intensityRaw = readStr(raw, ['intensity'], 'normal')
  const intensity: NormalizedPngtuberConfig['intensity'] =
    intensityRaw === 'subtle' || intensityRaw === 'energetic' ? intensityRaw : 'normal'
  const motionRaw = readStr(raw, ['motionMode'], 'loop')
  const motionMode: NormalizedPngtuberConfig['motionMode'] =
    motionRaw === 'onset' || motionRaw === 'volume' ? motionRaw : 'loop'

  const blinkMin = Math.max(500, readNum(raw, ['blinkMin'], 3000))
  const blinkMax = Math.max(blinkMin, readNum(raw, ['blinkMax'], 6000))

  return {
    expressions,
    defaultExpressionId: readStr(raw, ['defaultExpressionId'], expressions[0]?.id ?? 'default'),
    awayExpressionId: readStr(raw, ['awayExpressionId'], ''),
    threshold,
    closeThreshold,
    shoutThreshold,
    attackDelay: Math.max(0, readNum(raw, ['attackDelay'], 40)),
    releaseDelay: Math.max(0, readNum(raw, ['releaseDelay'], 220)),
    gain: Math.max(0.5, Math.min(3, readNum(raw, ['gain'], 1))),
    noiseSuppression: readBool(raw, ['noiseSuppression'], false),
    inputMode,
    speakingAnimation: readStr(raw, ['speakingAnimation'], 'bounce'),
    idleAnimation: readStr(raw, ['idleAnimation'], 'breathe'),
    intensity,
    motionMode,
    scale: Math.max(0.1, Math.min(3, readNum(raw, ['scale'], 1))),
    flipH: readBool(raw, ['flipH'], false),
    idleDim: readBool(raw, ['idleDim'], false),
    showGlow: readBool(raw, ['showGlow'], true),
    glowColor: readStr(raw, ['glowColor'], '#38bdf8'),
    shadow: readBool(raw, ['shadow'], true),
    blinkEnabled: readBool(raw, ['blinkEnabled'], true),
    blinkMin,
    blinkMax,
    blinkDuration: Math.max(50, Math.min(2000, readNum(raw, ['blinkDuration'], 130))),
    canvasWidth: Math.max(100, Math.min(3840, readNum(raw, ['canvasWidth'], 400))),
    canvasHeight: Math.max(100, Math.min(3840, readNum(raw, ['canvasHeight'], 500))),
    padding: Math.max(0, Math.min(300, readNum(raw, ['padding'], 40))),
    transitionMs: Math.max(0, Math.min(1000, readNum(raw, ['transitionMs'], 0))),
    pixelated: readBool(raw, ['pixelated'], false),
  }
}

export function PngtuberStage({
  cfg,
  isSpeaking,
  volume,
  expressionId,
  muted,
  away,
  fallbackName = 'PNGTuber',
}: {
  cfg: NormalizedPngtuberConfig
  isSpeaking: boolean
  volume: number
  expressionId: string
  muted: boolean
  away: boolean
  fallbackName?: string
}) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [containerSize, setContainerSize] = useState({ w: cfg.canvasWidth, h: cfg.canvasHeight })
  const [blinking, setBlinking] = useState(false)

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const update = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setContainerSize({ w: el.clientWidth, h: el.clientHeight })
      }
    }
    const ro = new ResizeObserver(update)
    ro.observe(el)
    const timer = window.setTimeout(update, 0)
    return () => {
      window.clearTimeout(timer)
      ro.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!cfg.blinkEnabled) return
    let t1 = 0
    let t2 = 0
    const schedule = () => {
      const wait = cfg.blinkMin + Math.random() * Math.max(0, cfg.blinkMax - cfg.blinkMin)
      t1 = window.setTimeout(() => {
        setBlinking(true)
        t2 = window.setTimeout(() => {
          setBlinking(false)
          schedule()
        }, cfg.blinkDuration)
      }, wait)
    }
    schedule()
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [cfg.blinkDuration, cfg.blinkEnabled, cfg.blinkMax, cfg.blinkMin])

  const speaking = isSpeaking && !muted && !away
  const targetExprId = away && cfg.awayExpressionId ? cfg.awayExpressionId : expressionId
  const expr =
    cfg.expressions.find((e) => e.id === targetExprId) ??
    cfg.expressions.find((e) => e.id === cfg.defaultExpressionId) ??
    cfg.expressions[0]!

  const selectSlotUrl = (): string => {
    if (speaking && expr.shoutImage && volume >= cfg.shoutThreshold) return expr.shoutImage
    const base = speaking
      ? expr.speakingImage || expr.idleImage
      : expr.idleImage || expr.speakingImage
    const blinkUrl = blinking ? (speaking ? expr.speakingBlinkImage : expr.idleBlinkImage) : ''
    return blinkUrl || base
  }

  const activeUrl = selectSlotUrl()
  const speakAnim = expr.speakingAnimation || cfg.speakingAnimation
  const idleAnim = expr.idleAnimation || cfg.idleAnimation
  const motionClass = speaking
    ? speakAnim !== 'none'
      ? `pngtuber-anim-${speakAnim}`
      : ''
    : idleAnim !== 'none'
      ? `pngtuber-idle-${idleAnim}`
      : ''

  const baseIntensity = cfg.intensity === 'subtle' ? 0.6 : cfg.intensity === 'energetic' ? 1.4 : 1
  const effectiveIntensity =
    baseIntensity *
    (speaking && cfg.motionMode === 'volume' ? Math.min(1, Math.max(0, volume / 100)) : 1)

  const fit = Math.min(containerSize.w / cfg.canvasWidth, containerSize.h / cfg.canvasHeight) || 1
  const safePad = Math.min(cfg.padding, (Math.min(cfg.canvasWidth, cfg.canvasHeight) - 1) / 2)

  const canvasStyle = {
    width: cfg.canvasWidth,
    height: cfg.canvasHeight,
    transform: `scale(${fit})`,
    '--pngtuber-intensity': String(effectiveIntensity),
  } as CSSProperties

  const stageStyle: CSSProperties = {
    inset: safePad,
    transform: `scale(${cfg.scale}) scaleX(${cfg.flipH ? -1 : 1})`,
    transformOrigin: 'bottom center',
    filter:
      speaking && cfg.showGlow
        ? `drop-shadow(0 0 18px ${cfg.glowColor})`
        : !speaking && cfg.idleDim
          ? 'brightness(0.88) saturate(0.92)'
          : undefined,
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        'relative flex size-full min-h-[260px] items-center justify-center overflow-hidden select-none',
        cfg.motionMode === 'onset' && speaking && 'pngtuber-motion-onset',
      )}
    >
      <div
        className="relative shrink-0 origin-center"
        style={canvasStyle}
      >
        <div
          className="absolute"
          style={stageStyle}
        >
          {cfg.shadow && activeUrl && (
            <div className="pointer-events-none absolute -bottom-2.5 left-1/4 h-5 w-1/2 rounded-full bg-slate-950/35 blur-[2px]" />
          )}
          <div
            className={cn(
              'pngtuber-motion-wrap absolute inset-0 origin-bottom will-change-transform',
              motionClass,
            )}
          >
            {activeUrl ? (
              <img
                src={activeUrl}
                alt={expr.name}
                draggable={false}
                className={cn(
                  'absolute inset-0 z-[2] size-full object-contain object-bottom',
                  cfg.pixelated && '[image-rendering:pixelated]',
                )}
              />
            ) : (
              <div
                className={cn(
                  'm-auto flex size-40 items-center justify-center rounded-full border-4 bg-gradient-to-br from-slate-800/90 to-slate-950/95 text-2xl font-bold text-slate-50 shadow-xl',
                  speaking ? 'border-emerald-400' : 'border-slate-500/35',
                )}
              >
                {fallbackName.slice(0, 2).toUpperCase()}
              </div>
            )}

            {expr.accessories.map((acc) => {
              const vis =
                acc.visible === 'always' ||
                (acc.visible === 'speaking' && speaking) ||
                (acc.visible === 'idle' && !speaking)
              if (!vis) return null
              return (
                <img
                  key={acc.id}
                  src={acc.image}
                  alt={acc.name}
                  draggable={false}
                  className={cn(
                    'absolute inset-0 size-full origin-bottom object-contain object-bottom',
                    cfg.pixelated && '[image-rendering:pixelated]',
                  )}
                  style={{
                    zIndex: acc.front ? 3 : 1,
                    transform: `translate(${acc.x}px, ${acc.y}px) rotate(${acc.rotation}deg) scale(${acc.scale})`,
                  }}
                />
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export function PngTuberWidget(props: ObsWidgetRenderProps) {
  if (props.roomCode) {
    return <PngTuberCollabWidget {...props} />
  }
  return <PngTuberSoloWidget {...props} />
}

function PngTuberSoloWidget({
  userId = '',
  channel = 'default',
  config,
  runtime,
  debug,
  isReady,
  subscribeFrame,
}: ObsWidgetRenderProps) {
  const cfg = normalizePngtuberConfig(config)
  const fallbackName = readStr(config, ['name', 'label'], 'PNGTuber')

  const [rtState, setRtState] = useState({
    expressionId: '',
    isSpeaking: false,
    volume: 0,
    muted: false,
    away: false,
    source: '',
    connected: false,
  })
  const [micSample, setMicSample] = useState({ volume: 0, speaking: false, error: '' })

  // SignalR pngtuber:channel:{userId}:{channel} subscription
  useEffect(() => {
    if (!userId) return
    const bus = getDefaultRealtimeBus()
    const topic = `pngtuber:channel:${userId}:${channel}`
    const unsub = bus.subscribe(topic, 'state', (payload) => {
      const rec = asRecord(payload)
      if (!rec) return
      setRtState((prev) => ({
        expressionId:
          rec.expressionId !== undefined ? readStr(rec, ['expressionId'], '') : prev.expressionId,
        isSpeaking: rec.isSpeaking !== undefined ? Boolean(rec.isSpeaking) : prev.isSpeaking,
        volume: rec.volume !== undefined ? readNum(rec, ['volume'], 0) : prev.volume,
        muted: rec.muted !== undefined ? Boolean(rec.muted) : prev.muted,
        away: rec.away !== undefined ? Boolean(rec.away) : prev.away,
        source: rec.source !== undefined ? readStr(rec, ['source'], '') : prev.source,
        connected: true,
      }))
    })
    return () => unsub()
  }, [channel, userId])

  // Frame subscription (for local Studio preview / controller tests)
  useEffect(() => {
    return subscribeFrame?.((payload) => {
      const level = readNum(payload, ['level', 'volume'], Number.NaN)
      const sp = payload.speaking ?? payload.isSpeaking
      if (Number.isFinite(level) || typeof sp === 'boolean') {
        const vol = Number.isFinite(level) ? (level <= 1 ? level * 100 : level) : sp ? 60 : 0
        setMicSample({
          volume: vol,
          speaking: typeof sp === 'boolean' ? sp : vol >= cfg.threshold,
          error: '',
        })
      }
    })
  }, [cfg.threshold, subscribeFrame])

  // Local microphone VAD when inputMode === 'microphone'
  useEffect(() => {
    if (cfg.inputMode !== 'microphone' || !isReady) return
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return

    let disposed = false
    let stream: MediaStream | null = null
    let audioCtx: AudioContext | null = null
    let rafId = 0

    const startMic = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            noiseSuppression: cfg.noiseSuppression,
            echoCancellation: true,
            autoGainControl: false,
          },
        })
        if (disposed) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        audioCtx = new AudioContext()
        const src = audioCtx.createMediaStreamSource(stream)
        const analyser = audioCtx.createAnalyser()
        analyser.fftSize = 512
        src.connect(analyser)
        const data = new Uint8Array(analyser.frequencyBinCount)

        let speaking = false
        let aboveSince = 0
        let belowSince = 0

        const tick = () => {
          if (disposed) return
          analyser.getByteTimeDomainData(data)
          let sum = 0
          for (let i = 0; i < data.length; i += 1) {
            const v = ((data[i] ?? 128) - 128) / 128
            sum += v * v
          }
          const rms = Math.sqrt(sum / data.length)
          const vol = Math.min(100, rms * 260 * cfg.gain)
          const now = performance.now()

          if (!speaking) {
            if (vol >= cfg.threshold) {
              if (!aboveSince) aboveSince = now
              if (now - aboveSince >= cfg.attackDelay) {
                speaking = true
                belowSince = 0
              }
            } else {
              aboveSince = 0
            }
          } else if (vol < cfg.closeThreshold) {
            if (!belowSince) belowSince = now
            if (now - belowSince >= cfg.releaseDelay) {
              speaking = false
              aboveSince = 0
            }
          } else {
            belowSince = 0
          }

          setMicSample({ volume: vol, speaking, error: '' })
          rafId = requestAnimationFrame(tick)
        }

        rafId = requestAnimationFrame(tick)
      } catch (err) {
        if (!disposed) {
          setMicSample((prev) => ({
            ...prev,
            error: err instanceof Error ? err.message : '麦克风不可用',
          }))
        }
      }
    }

    void startMic()

    return () => {
      disposed = true
      cancelAnimationFrame(rafId)
      stream?.getTracks().forEach((t) => t.stop())
      void audioCtx?.close().catch(() => {})
    }
  }, [
    cfg.attackDelay,
    cfg.closeThreshold,
    cfg.gain,
    cfg.inputMode,
    cfg.noiseSuppression,
    cfg.releaseDelay,
    cfg.threshold,
    isReady,
  ])

  const effectiveSpeaking =
    cfg.inputMode === 'microphone'
      ? micSample.speaking || readBool(runtime, ['speaking', 'isTalking'], false)
      : rtState.isSpeaking || readBool(runtime, ['speaking', 'isTalking'], false)
  const effectiveVolume =
    cfg.inputMode === 'microphone'
      ? micSample.volume
      : rtState.volume || readNum(runtime, ['volume'], 0)
  const effectiveExpr =
    rtState.expressionId || readStr(runtime, ['expressionId'], cfg.defaultExpressionId)

  return (
    <div className="relative flex size-full items-center justify-center">
      <PngtuberStage
        cfg={cfg}
        isSpeaking={effectiveSpeaking}
        volume={effectiveVolume}
        expressionId={effectiveExpr}
        muted={rtState.muted}
        away={rtState.away}
        fallbackName={fallbackName}
      />

      {debug && (
        <Card className="fixed left-3 top-3 z-20 w-[min(360px,calc(100vw-24px))] border-white/15 bg-slate-950/90 text-xs text-slate-100">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs">
              <span>PNGTuber · OBS 诊断</span>
              <Badge variant="secondary">{rtState.connected ? '已连接' : '待机'}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-[11px] text-slate-300">
            <div>
              用户 {userId || '未指定'} · 频道 {channel} · 输入 {cfg.inputMode}
            </div>
            <div>
              表情 {effectiveExpr} · 音量 {Math.round(effectiveVolume)} ·{' '}
              {rtState.muted
                ? '静音'
                : rtState.away
                  ? '暂离'
                  : effectiveSpeaking
                    ? '说话中'
                    : '安静'}
            </div>
            {micSample.error && <div className="text-amber-300">{micSample.error}</div>}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
