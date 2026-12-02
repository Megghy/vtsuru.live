import type { VfxLayerConfig } from '@vtsuru/scene-core/obs-scene'

export type ResolvedVfxMediaFormat = 'video' | 'image' | 'lottie' | 'rive' | 'svga' | 'pag'

export function detectVfxMediaFormat(
  url: string,
  declared: VfxLayerConfig['media']['format'],
): ResolvedVfxMediaFormat {
  if (declared && declared !== 'auto') return declared
  const clean = url.trim().split(/[?#]/)[0]?.toLowerCase() ?? ''
  if (clean.endsWith('.lottie') || clean.endsWith('.json')) return 'lottie'
  if (clean.endsWith('.riv')) return 'rive'
  if (clean.endsWith('.svga')) return 'svga'
  if (clean.endsWith('.pag')) return 'pag'
  if (/\.(webm|mp4|mov|m4v|ogv)$/i.test(clean)) return 'video'
  return 'image'
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '')
  if (clean.length === 3) {
    const r = Number.parseInt((clean[0] ?? 'f') + (clean[0] ?? 'f'), 16) / 255
    const g = Number.parseInt((clean[1] ?? 'f') + (clean[1] ?? 'f'), 16) / 255
    const b = Number.parseInt((clean[2] ?? 'f') + (clean[2] ?? 'f'), 16) / 255
    return [Number.isFinite(r) ? r : 1, Number.isFinite(g) ? g : 1, Number.isFinite(b) ? b : 1]
  }
  if (clean.length >= 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16) / 255
    const g = Number.parseInt(clean.slice(2, 4), 16) / 255
    const b = Number.parseInt(clean.slice(4, 6), 16) / 255
    return [Number.isFinite(r) ? r : 1, Number.isFinite(g) ? g : 1, Number.isFinite(b) ? b : 1]
  }
  return [0, 1, 0]
}

export function mountLottiePlayer(
  container: HTMLDivElement,
  url: string,
  options: {
    loop: boolean
    objectFit: 'contain' | 'cover' | 'fill'
    playbackRate: number
  },
  onError: (msg: string) => void,
): () => void {
  let disposed = false
  let anim: { destroy: () => void } | null = null

  const run = async () => {
    try {
      const lottieMod = await import('lottie-web')
      if (disposed) return
      const lottie = lottieMod.default
      const cleanUrl = url.trim().split(/[?#]/)[0]?.toLowerCase() ?? ''
      let animationData: Record<string, unknown>

      if (cleanUrl.endsWith('.lottie')) {
        const [{ default: JSZip }, resp] = await Promise.all([import('jszip'), fetch(url)])
        if (disposed) return
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
        const zip = await JSZip.loadAsync(await resp.arrayBuffer())
        if (disposed) return

        let animPath = ''
        const manifestFile = zip.file('manifest.json')
        if (manifestFile) {
          const manifest = JSON.parse(await manifestFile.async('string')) as {
            animations?: Array<{ id?: string; path?: string }>
          }
          const first = manifest.animations?.[0]
          if (first?.path) animPath = first.path.replace(/^\/+/, '')
          else if (first?.id) animPath = `animations/${first.id}.json`
        }
        const animEntry =
          (animPath ? zip.file(animPath) : null) ||
          Object.values(zip.files).find(
            (f) => !f.dir && f.name.endsWith('.json') && !f.name.endsWith('manifest.json'),
          )
        if (!animEntry) throw new Error('.lottie 压缩包中未找到动画 JSON')
        animationData = JSON.parse(await animEntry.async('string')) as Record<string, unknown>
      } else {
        const resp = await fetch(url)
        if (disposed) return
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
        animationData = (await resp.json()) as Record<string, unknown>
      }

      if (disposed) return
      container.innerHTML = ''
      const instance = lottie.loadAnimation({
        container,
        renderer: 'svg',
        loop: options.loop,
        autoplay: true,
        animationData,
        rendererSettings: {
          preserveAspectRatio:
            options.objectFit === 'cover'
              ? 'xMidYMid slice'
              : options.objectFit === 'fill'
                ? 'none'
                : 'xMidYMid meet',
        },
      })
      instance.setSpeed(Math.max(0.25, Math.min(4, options.playbackRate || 1)))
      anim = instance
    } catch (err) {
      if (!disposed) {
        onError(`Lottie 加载失败: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  void run()

  return () => {
    disposed = true
    anim?.destroy()
    container.innerHTML = ''
  }
}

export function mountRivePlayer(
  canvas: HTMLCanvasElement,
  url: string,
  options: {
    objectFit: 'contain' | 'cover' | 'fill'
    artboard?: string
    stateMachine?: string
  },
  onError: (msg: string) => void,
): () => void {
  let disposed = false
  let cleanupInstance: (() => void) | null = null

  const run = async () => {
    try {
      const [{ Rive, RuntimeLoader, Layout, Fit, Alignment }, wasmUrlMod] = await Promise.all([
        import('@rive-app/canvas'),
        import('@rive-app/canvas/rive.wasm?url'),
      ])
      if (disposed) return
      RuntimeLoader.setWasmUrl(wasmUrlMod.default)

      const fit =
        options.objectFit === 'cover'
          ? Fit.Cover
          : options.objectFit === 'fill'
            ? Fit.Fill
            : Fit.Contain

      const instance = new Rive({
        src: url,
        canvas,
        autoplay: true,
        artboard: options.artboard || undefined,
        stateMachines: options.stateMachine || undefined,
        layout: new Layout({ fit, alignment: Alignment.Center }),
        onLoad: () => {
          if (!disposed) instance.resizeDrawingSurfaceToCanvas()
        },
        onLoadError: () => {
          if (!disposed) onError('Rive (.riv) 文件加载或解析失败')
        },
      })

      const ro = new ResizeObserver(() => {
        if (!disposed) instance.resizeDrawingSurfaceToCanvas()
      })
      ro.observe(canvas)
      cleanupInstance = () => {
        ro.disconnect()
        instance.cleanup()
      }
    } catch (err) {
      if (!disposed) {
        onError(`Rive 初始化失败: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  void run()

  return () => {
    disposed = true
    cleanupInstance?.()
  }
}

export function mountSvgaPlayer(
  canvas: HTMLCanvasElement,
  url: string,
  options: { loop: boolean },
  onError: (msg: string) => void,
): () => void {
  let disposed = false
  let cleanupInstance: (() => void) | null = null

  const run = async () => {
    try {
      const { Parser, Player } = await import('svga')
      if (disposed) return
      const parser = new Parser({ isDisableWebWorker: false })
      const player = new Player({
        container: canvas,
        loop: options.loop ? 0 : 1,
      })
      cleanupInstance = () => {
        player.stop()
        player.destroy()
        parser.destroy()
      }
      const videoEntity = await parser.load(url)
      if (disposed) {
        cleanupInstance()
        return
      }
      await player.mount(videoEntity)
      if (disposed) {
        cleanupInstance()
        return
      }
      player.start()
    } catch (err) {
      if (!disposed) {
        onError(`SVGA 加载失败: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  void run()

  return () => {
    disposed = true
    cleanupInstance?.()
  }
}

type PagModule = Awaited<ReturnType<(typeof import('libpag'))['PAGInit']>>
let pagRuntimePromise: Promise<PagModule> | null = null

async function getPagRuntime(): Promise<PagModule> {
  if (!pagRuntimePromise) {
    pagRuntimePromise = Promise.all([
      import('libpag'),
      import('../../node_modules/libpag/lib/libpag.wasm?url'),
    ]).then(([pagMod, wasmUrlMod]) =>
      pagMod.PAGInit({
        locateFile: () => wasmUrlMod.default,
      }),
    )
  }
  return pagRuntimePromise
}

export function mountPagPlayer(
  canvas: HTMLCanvasElement,
  url: string,
  options: { loop: boolean },
  onError: (msg: string) => void,
): () => void {
  let disposed = false
  let cleanupInstance: (() => void) | null = null

  const run = async () => {
    try {
      const [PAG, resp] = await Promise.all([getPagRuntime(), fetch(url)])
      if (disposed) return
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const buffer = await resp.arrayBuffer()
      if (disposed) return
      const pagFile = await PAG.PAGFile.load(buffer)
      if (disposed) {
        pagFile.destroy()
        return
      }
      canvas.width = pagFile.width() || 512
      canvas.height = pagFile.height() || 512
      const pagView = await PAG.PAGView.init(pagFile, canvas)
      if (!pagView) {
        pagFile.destroy()
        throw new Error('PAGView 初始化失败')
      }
      if (disposed) {
        pagView.destroy()
        pagFile.destroy()
        return
      }
      pagView.setRepeatCount(options.loop ? 0 : 1)
      await pagView.play()
      cleanupInstance = () => {
        pagView.stop()
        pagView.destroy()
        pagFile.destroy()
      }
    } catch (err) {
      if (!disposed) {
        onError(`PAG 加载失败: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  void run()

  return () => {
    disposed = true
    cleanupInstance?.()
  }
}

export interface KeyedVideoParams {
  alphaMode: 'luma-key' | 'chroma-key'
  keyColor: string
  keyThreshold: number
  keySmoothness: number
  tintColor: string
  tintStrength: number
  active: boolean
}

export function mountWebglKeyedVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  getParams: () => KeyedVideoParams,
  onError: (msg: string) => void,
): (() => void) | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false })
  if (!gl) return null

  const vsSrc = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `
  const fsSrc = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform int uMode;
    uniform vec3 uKeyColor;
    uniform float uThreshold;
    uniform float uSmoothness;
    uniform vec3 uTintColor;
    uniform float uTintStrength;

    void main() {
      vec4 tex = texture2D(uTex, vUv);
      vec3 col = tex.rgb;
      float alpha = tex.a;

      if (uMode == 1) {
        float peak = max(col.r, max(col.g, col.b));
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float signal = mix(luma, peak, 0.65);
        alpha = smoothstep(uThreshold, uThreshold + max(0.01, uSmoothness), signal);
        col = alpha > 0.005 ? min(vec3(1.0), col / max(alpha, 0.25)) : vec3(0.0);
      } else if (uMode == 2) {
        float dist = distance(col, uKeyColor);
        alpha = smoothstep(uThreshold, uThreshold + max(0.01, uSmoothness), dist);
      }

      if (uTintStrength > 0.001) {
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 tinted = uTintColor * max(lum * 1.4, 0.25);
        col = mix(col, tinted, uTintStrength);
      }

      gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }
  `

  const compile = (type: number, src: string) => {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader)
      return null
    }
    return shader
  }

  const vs = compile(gl.VERTEX_SHADER, vsSrc)
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc)
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs)
    if (fs) gl.deleteShader(fs)
    return null
  }

  const prog = gl.createProgram()
  if (!prog) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    return null
  }
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  gl.deleteShader(vs)
  gl.deleteShader(fs)

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog)
    return null
  }

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  )
  const posLoc = gl.getAttribLocation(prog, 'aPos')
  gl.enableVertexAttribArray(posLoc)
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

  const uMode = gl.getUniformLocation(prog, 'uMode')
  const uKeyColor = gl.getUniformLocation(prog, 'uKeyColor')
  const uThreshold = gl.getUniformLocation(prog, 'uThreshold')
  const uSmoothness = gl.getUniformLocation(prog, 'uSmoothness')
  const uTintColor = gl.getUniformLocation(prog, 'uTintColor')
  const uTintStrength = gl.getUniformLocation(prog, 'uTintStrength')

  const activateProgram = gl.useProgram.bind(gl)

  let rafId = 0
  let stopped = false

  const draw = () => {
    if (stopped) return
    const p = getParams()
    if (p.active && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        gl.viewport(0, 0, canvas.width, canvas.height)
      }
      try {
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
        activateProgram(prog)
        gl.uniform1i(uMode, p.alphaMode === 'chroma-key' ? 2 : 1)
        const kc = hexToRgb01(p.keyColor)
        gl.uniform3f(uKeyColor, kc[0], kc[1], kc[2])
        gl.uniform1f(uThreshold, p.keyThreshold)
        gl.uniform1f(uSmoothness, p.keySmoothness)
        const tc = hexToRgb01(p.tintColor)
        gl.uniform3f(uTintColor, tc[0], tc[1], tc[2])
        gl.uniform1f(uTintStrength, p.tintStrength)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
      } catch {
        onError('视频跨域未开启 CORS，无法读取像素去底')
        stopped = true
        return
      }
    }
    rafId = requestAnimationFrame(draw)
  }

  void video.play().catch(() => {})
  rafId = requestAnimationFrame(draw)

  return () => {
    stopped = true
    cancelAnimationFrame(rafId)
    gl.deleteTexture(tex)
    gl.deleteBuffer(buf)
    gl.deleteProgram(prog)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
