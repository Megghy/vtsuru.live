import {
  CUSTOM_TSX_LIMITS,
  DEFAULT_CUSTOM_TSX_TEMPLATE,
  VTSURU_SANDBOX_DTS,
} from '@vtsuru/scene-core/user-page'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Progress,
  Spin,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { RotateCcw, Save } from 'lucide-react'
import type * as MonacoNs from 'monaco-editor'
import { useEffect, useMemo, useRef, useState } from 'react'

export type MonacoModalConfig =
  | {
      mode: 'tsx'
      title: string
      tsxSource: string
      cssSource: string
      onSave: (next: { tsxSource: string; cssSource: string }) => void
    }
  | {
      mode: 'global-css'
      title: string
      cssSource: string
      onSave: (nextCss: string) => void
    }

interface MonacoCodeModalProps {
  config: MonacoModalConfig | null
  onClose: () => void
}

const GLOBAL_CSS_MAX_BYTES = 64 * 1024

let monacoConfigured = false

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KiB`
}

function ensureMonacoEnvironment() {
  const win = window as unknown as {
    MonacoEnvironment?: { getWorker: () => Worker }
  }
  if (win.MonacoEnvironment) return
  win.MonacoEnvironment = {
    getWorker() {
      const blob = new Blob(['self.onmessage = () => {}'], { type: 'application/javascript' })
      return new Worker(URL.createObjectURL(blob))
    },
  }
}

function MonacoCodeModalBody({
  config,
  onClose,
}: {
  config: MonacoModalConfig
  onClose: () => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const editorRef = useRef<MonacoNs.editor.IStandaloneCodeEditor | null>(null)
  const monacoRef = useRef<typeof MonacoNs | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'tsx' | 'css'>(config.mode === 'tsx' ? 'tsx' : 'css')
  const [tsxDraft, setTsxDraft] = useState(config.mode === 'tsx' ? config.tsxSource : '')
  const [cssDraft, setCssDraft] = useState(config.cssSource)

  const activeTabRef = useRef(activeTab)
  const initialTsxRef = useRef(tsxDraft)
  const initialCssRef = useRef(cssDraft)

  useEffect(() => {
    let disposed = false
    let cleanupSubscription: (() => void) | null = null

    const mountMonaco = async () => {
      try {
        const monaco = await import('monaco-editor')
        if (disposed || !containerRef.current) return
        monacoRef.current = monaco
        ensureMonacoEnvironment()

        if (!monacoConfigured) {
          monacoConfigured = true
          monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
            target: monaco.languages.typescript.ScriptTarget.ES2020,
            module: monaco.languages.typescript.ModuleKind.ESNext,
            moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
            jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
            allowNonTsExtensions: true,
            strict: false,
            noEmit: true,
          })
          monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
            noSemanticValidation: false,
            noSyntaxValidation: false,
          })
          monaco.languages.typescript.typescriptDefaults.addExtraLib(
            VTSURU_SANDBOX_DTS,
            'file:///vtsuru-sandbox.d.ts',
          )
        }

        const isDark = document.documentElement.classList.contains('dark')
        const initTab = activeTabRef.current
        const modelUri = monaco.Uri.parse(
          initTab === 'tsx' ? 'file:///custom-block.tsx' : 'file:///custom-styles.css',
        )
        const initValue = initTab === 'tsx' ? initialTsxRef.current : initialCssRef.current
        const existingModel = monaco.editor.getModel(modelUri)
        const model =
          existingModel ??
          monaco.editor.createModel(initValue, initTab === 'tsx' ? 'typescript' : 'css', modelUri)
        if (model.getValue() !== initValue) {
          model.setValue(initValue)
        }

        const instance = monaco.editor.create(containerRef.current, {
          model,
          theme: isDark ? 'vs-dark' : 'vs',
          automaticLayout: true,
          minimap: { enabled: false },
          fontSize: 13,
          tabSize: 2,
          wordWrap: 'on',
          scrollBeyondLastLine: false,
        })

        editorRef.current = instance
        const sub = instance.onDidChangeModelContent(() => {
          const val = instance.getValue()
          if (activeTabRef.current === 'tsx') {
            setTsxDraft(val)
          } else {
            setCssDraft(val)
          }
        })
        cleanupSubscription = () => {
          sub.dispose()
          instance.dispose()
          editorRef.current = null
        }
        setLoading(false)
      } catch {
        if (!disposed) {
          setLoading(false)
          toast.error('Monaco 编辑器加载失败')
        }
      }
    }

    void mountMonaco()
    return () => {
      disposed = true
      cleanupSubscription?.()
    }
  }, [])

  const switchTab = (nextTab: 'tsx' | 'css') => {
    setActiveTab(nextTab)
    activeTabRef.current = nextTab
    const monaco = monacoRef.current
    const editor = editorRef.current
    if (!monaco || !editor) return
    const uri = monaco.Uri.parse(
      nextTab === 'tsx' ? 'file:///custom-block.tsx' : 'file:///custom-styles.css',
    )
    const nextVal = nextTab === 'tsx' ? tsxDraft : cssDraft
    const existing = monaco.editor.getModel(uri)
    const model =
      existing ?? monaco.editor.createModel(nextVal, nextTab === 'tsx' ? 'typescript' : 'css', uri)
    if (model.getValue() !== nextVal) {
      model.setValue(nextVal)
    }
    editor.setModel(model)
  }

  const quota = useMemo(() => {
    if (config.mode === 'global-css') {
      const used = utf8ByteLength(cssDraft)
      return {
        used,
        limit: GLOBAL_CSS_MAX_BYTES,
        pct: Math.min(100, Math.round((used / GLOBAL_CSS_MAX_BYTES) * 100)),
        exceeded: used > GLOBAL_CSS_MAX_BYTES,
      }
    }
    const used = activeTab === 'tsx' ? utf8ByteLength(tsxDraft) : utf8ByteLength(cssDraft)
    const limit =
      activeTab === 'tsx' ? CUSTOM_TSX_LIMITS.maxTsxBytes : CUSTOM_TSX_LIMITS.maxCssBytes
    return {
      used,
      limit,
      pct: Math.min(100, Math.round((used / limit) * 100)),
      exceeded:
        utf8ByteLength(tsxDraft) > CUSTOM_TSX_LIMITS.maxTsxBytes ||
        utf8ByteLength(cssDraft) > CUSTOM_TSX_LIMITS.maxCssBytes,
    }
  }, [activeTab, config.mode, cssDraft, tsxDraft])

  const handleResetTemplate = () => {
    setTsxDraft(DEFAULT_CUSTOM_TSX_TEMPLATE)
    if (activeTab === 'tsx' && editorRef.current) {
      editorRef.current.setValue(DEFAULT_CUSTOM_TSX_TEMPLATE)
    }
    toast.info('已恢复默认 TSX 组件模板')
  }

  const handleSave = () => {
    if (quota.exceeded) {
      toast.error('代码体积超出字节上限，请精简后再保存')
      return
    }
    if (config.mode === 'global-css') {
      config.onSave(cssDraft)
    } else {
      config.onSave({ tsxSource: tsxDraft, cssSource: cssDraft })
    }
    onClose()
    toast.success('代码已写入草稿')
  }

  return (
    <>
      <DialogHeader className="shrink-0">
        <div className="flex-between gap-3 pr-8">
          <div>
            <DialogTitle>{config.title}</DialogTitle>
            <DialogDescription>
              {config.mode === 'tsx'
                ? '已注入 window.vtsuru 沙箱类型声明（React JSX 模式），支持自动补全与类型提示。'
                : '全局自定义 CSS 会注入公开主页（上限 64 KiB），保存后可在实时预览中验证。'}
            </DialogDescription>
          </div>
          {config.mode === 'tsx' ? (
            <div className="flex items-center gap-2 shrink-0">
              <Tabs
                value={activeTab}
                onValueChange={(v) => {
                  if (v === 'tsx' || v === 'css') switchTab(v)
                }}
              >
                <TabsList>
                  <TabsTrigger value="tsx">组件 (.tsx)</TabsTrigger>
                  <TabsTrigger value="css">伴随样式 (.css)</TabsTrigger>
                </TabsList>
              </Tabs>
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetTemplate}
              >
                <RotateCcw className="size-3.5" />
                重置默认模板
              </Button>
            </div>
          ) : null}
        </div>
      </DialogHeader>

      <div className="relative flex-1 min-h-0 rounded-lg border border-border overflow-hidden bg-background">
        {loading ? (
          <div className="absolute inset-0 z-10 flex-center bg-background/80">
            <Spin label="正在按需加载 Monaco 编辑器..." />
          </div>
        ) : null}
        <div
          ref={containerRef}
          className="size-full"
        />
      </div>

      <div className="shrink-0 space-y-1.5">
        <div className="flex-between text-xs">
          <span className="text-muted-foreground">
            当前配额：{formatBytes(quota.used)} / {formatBytes(quota.limit)}
          </span>
          <Badge variant={quota.exceeded ? 'destructive' : 'outline'}>{quota.pct}%</Badge>
        </div>
        <Progress value={quota.pct} />
      </div>

      <DialogFooter className="shrink-0">
        <Button
          variant="outline"
          onClick={onClose}
        >
          取消
        </Button>
        <Button
          variant="brand"
          disabled={quota.exceeded}
          onClick={handleSave}
        >
          <Save className="size-3.5" />
          应用到草稿
        </Button>
      </DialogFooter>
    </>
  )
}

export function MonacoCodeModal({ config, onClose }: MonacoCodeModalProps) {
  return (
    <Dialog
      open={Boolean(config)}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent className="sm:max-w-5xl h-[82vh] flex flex-col p-4 gap-3">
        {config ? (
          <MonacoCodeModalBody
            key={`${config.mode}:${config.title}`}
            config={config}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
