import { FileKind } from '@vtsuru/api/generated'
import {
  CUSTOM_TSX_LIMITS,
  DEFAULT_CUSTOM_TSX_TEMPLATE,
  VTSURU_SANDBOX_DTS,
  type CustomTsxAsset,
} from '@vtsuru/scene-core/user-page'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FormField,
  Input,
  Progress,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  ScrollArea,
  Spin,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { AlertTriangle, CheckCircle2, Code2, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import type * as MonacoNs from 'monaco-editor'
import { useEffect, useMemo, useRef, useState } from 'react'

import { FileAssetField, withRowKeys } from './block-inspectors/inspectorShared'
import { inspectCustomCssAsync } from './cssAstGuard'
import { TsxSandboxPreview } from './TsxSandboxPreview'

export type MonacoModalConfig =
  | {
      mode: 'tsx'
      title: string
      tsxSource: string
      cssSource: string
      assets?: CustomTsxAsset[]
      onSave: (next: { tsxSource: string; cssSource: string; assets: CustomTsxAsset[] }) => void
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

const SDK_SNIPPETS: Array<{ label: string; code: string }> = [
  {
    label: '读取主播上下文 (getContext)',
    code: `const ctx = await window.vtsuru.getContext()\n`,
  },
  {
    label: '读取实时歌单 (getSongs)',
    code: `const songs = await window.vtsuru.getSongs({ limit: 20 })\n`,
  },
  {
    label: '读取本周日程 (getSchedule)',
    code: `const schedule = await window.vtsuru.getSchedule()\n`,
  },
  {
    label: '读取签到排行 (getCheckInRanking)',
    code: `const ranking = await window.vtsuru.getCheckInRanking({ limit: 10 })\n`,
  },
  {
    label: '读取提问箱回复 (getQuestions)',
    code: `const questions = await window.vtsuru.getQuestions({ limit: 10 })\n`,
  },
  {
    label: '读取积分商品 (getPointGoods)',
    code: `const goods = await window.vtsuru.getPointGoods()\n`,
  },
  {
    label: '触发点歌指令 (requestSong)',
    code: `await window.vtsuru.requestSong('夜に駆ける')\n`,
  },
  {
    label: '引用绑定媒体资源 (getAssetUrl)',
    code: `const imgUrl = window.vtsuru.getAssetUrl('banner')\n`,
  },
  {
    label: '发送站内提示 (toast)',
    code: `await window.vtsuru.toast('操作完成', 'success')\n`,
  },
]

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
  const [activeTab, setActiveTab] = useState<'tsx' | 'css' | 'assets'>(
    config.mode === 'tsx' ? 'tsx' : 'css',
  )
  const [tsxDraft, setTsxDraft] = useState(config.mode === 'tsx' ? config.tsxSource : '')
  const [cssDraft, setCssDraft] = useState(config.cssSource)
  const [assetsDraft, setAssetsDraft] = useState<CustomTsxAsset[]>(
    config.mode === 'tsx' ? (config.assets ?? []) : [],
  )

  const [debouncedPreview, setDebouncedPreview] = useState(() => ({
    tsxSource: config.mode === 'tsx' ? config.tsxSource : '',
    cssSource: config.cssSource,
    assets: config.mode === 'tsx' ? (config.assets ?? []) : [],
  }))
  const [diagnostics, setDiagnostics] = useState<string[]>([])
  const [globalCssIssues, setGlobalCssIssues] = useState<string[]>([])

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
        const initTab = activeTabRef.current === 'tsx' ? 'tsx' : 'css'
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
          } else if (activeTabRef.current === 'css') {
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

  // Debounce TSX sandbox live preview updates
  useEffect(() => {
    if (config.mode !== 'tsx') return
    const timer = window.setTimeout(() => {
      setDebouncedPreview({
        tsxSource: tsxDraft,
        cssSource: cssDraft,
        assets: assetsDraft,
      })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [assetsDraft, config.mode, cssDraft, tsxDraft])

  // Validate Global CSS AST live
  useEffect(() => {
    if (config.mode !== 'global-css') return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void inspectCustomCssAsync(cssDraft, GLOBAL_CSS_MAX_BYTES).then((res) => {
        if (!cancelled) {
          setGlobalCssIssues(
            res.issues.map((item) => `第 ${item.line}:${item.column} 行：${item.message}`),
          )
        }
        return undefined
      })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [config.mode, cssDraft])

  const switchTab = (nextTab: 'tsx' | 'css' | 'assets') => {
    setActiveTab(nextTab)
    activeTabRef.current = nextTab
    if (nextTab === 'assets') return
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

  const insertSnippet = (code: string) => {
    const editor = editorRef.current
    if (!editor) return
    if (activeTab !== 'tsx') switchTab('tsx')
    const selection = editor.getSelection()
    if (selection) {
      editor.executeEdits('sdk-snippet', [{ range: selection, text: code }])
      editor.focus()
    }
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
      if (globalCssIssues.length > 0) {
        toast.error('CSS 安全校验未通过，请先修复告警')
        return
      }
      config.onSave(cssDraft)
    } else {
      const invalidAsset = assetsDraft.find(
        (a) => !a.key || !CUSTOM_TSX_LIMITS.assetKeyRegex.test(a.key),
      )
      if (invalidAsset) {
        toast.error('绑定资源 key 仅支持小写字母、数字和连字符')
        return
      }
      config.onSave({ tsxSource: tsxDraft, cssSource: cssDraft, assets: assetsDraft })
    }
    onClose()
    toast.success('代码已写入草稿')
  }

  return (
    <>
      <DialogHeader className="shrink-0">
        <div className="flex-between gap-3 pr-8 flex-wrap">
          <div>
            <DialogTitle>{config.title}</DialogTitle>
            <DialogDescription>
              {config.mode === 'tsx'
                ? '已注入 window.vtsuru 沙箱类型声明，支持实时 Sucrase 编译与 CSS AST 安全检查。'
                : '全局自定义 CSS 会注入公开主页（上限 64 KiB），保存前自动执行 css-tree AST 安全校验。'}
            </DialogDescription>
          </div>
          {config.mode === 'tsx' ? (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Tabs
                value={activeTab}
                onValueChange={(v) => {
                  if (v === 'tsx' || v === 'css' || v === 'assets') switchTab(v)
                }}
              >
                <TabsList>
                  <TabsTrigger value="tsx">组件 (.tsx)</TabsTrigger>
                  <TabsTrigger value="css">样式 (.css)</TabsTrigger>
                  <TabsTrigger value="assets">资源 ({assetsDraft.length})</TabsTrigger>
                </TabsList>
              </Tabs>

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="xs"
                    />
                  }
                >
                  <Code2 className="size-3.5" />
                  插入 SDK 片段
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-64">
                  {SDK_SNIPPETS.map((snippet) => (
                    <DropdownMenuItem
                      key={snippet.label}
                      onClick={() => insertSnippet(snippet.code)}
                    >
                      {snippet.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                variant="outline"
                size="xs"
                onClick={handleResetTemplate}
              >
                <RotateCcw className="size-3.5" />
                默认模板
              </Button>
            </div>
          ) : null}
        </div>
      </DialogHeader>

      {config.mode === 'tsx' ? (
        <div className="flex-1 min-h-0 rounded-lg border border-border overflow-hidden">
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel
              defaultSize={58}
              minSize={35}
            >
              <div className="relative size-full bg-background">
                {loading && activeTab !== 'assets' ? (
                  <div className="absolute inset-0 z-10 flex-center bg-background/80">
                    <Spin label="正在加载 Monaco 编辑器..." />
                  </div>
                ) : null}
                <div
                  ref={containerRef}
                  className={activeTab === 'assets' ? 'hidden' : 'size-full'}
                />
                {activeTab === 'assets' ? (
                  <ScrollArea className="size-full p-3">
                    <div className="space-y-3">
                      <div className="flex-between gap-2">
                        <div className="text-xs text-muted-foreground">
                          绑定资源可通过{' '}
                          <code className="font-mono">window.vtsuru.getAssetUrl(key)</code> 或 CSS
                          变量 <code className="font-mono">--vtsuru-asset-key</code> 引用。
                        </div>
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={assetsDraft.length >= CUSTOM_TSX_LIMITS.maxAssets}
                          onClick={() =>
                            setAssetsDraft((prev) => [
                              ...prev,
                              { key: `asset-${prev.length + 1}`, url: '' },
                            ])
                          }
                        >
                          <Plus className="size-3" />
                          添加资源
                        </Button>
                      </div>
                      {withRowKeys(assetsDraft, 'asset').map(({ rowKey, pos: idx }) => {
                        const asset = assetsDraft[idx]!
                        return (
                          <div
                            key={rowKey}
                            className="rounded-md border border-border p-2.5 space-y-2"
                          >
                            <div className="flex items-center gap-2">
                              <FormField
                                label="资源键名 (key)"
                                className="flex-1"
                              >
                                <Input
                                  value={asset.key}
                                  placeholder="如：banner、bgm"
                                  onChange={(e) =>
                                    setAssetsDraft((prev) =>
                                      prev.map((x, i) =>
                                        i === idx ? { ...x, key: e.target.value } : x,
                                      ),
                                    )
                                  }
                                />
                              </FormField>
                              <CopyButton
                                text={`window.vtsuru.getAssetUrl('${asset.key}')`}
                                variant="outline"
                                tooltip="复制 SDK 引用代码"
                              />
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                className="text-destructive"
                                onClick={() =>
                                  setAssetsDraft((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="删除资源绑定"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                            <FileAssetField
                              label="文件或 URL"
                              kind={FileKind.Image}
                              fileValue={asset.file}
                              urlValue={asset.url ?? ''}
                              onFileChange={(f) =>
                                setAssetsDraft((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, file: f ?? undefined } : x,
                                  ),
                                )
                              }
                              onUrlChange={(url) =>
                                setAssetsDraft((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, url } : x)),
                                )
                              }
                            />
                          </div>
                        )
                      })}
                    </div>
                  </ScrollArea>
                ) : null}
              </div>
            </ResizablePanel>

            <ResizableHandle withHandle />

            <ResizablePanel
              defaultSize={42}
              minSize={25}
            >
              <div className="h-full flex flex-col bg-muted/20 overflow-hidden">
                <div className="px-3 py-2 border-b border-border flex-between text-xs">
                  <span className="font-semibold text-foreground">实时沙箱预览</span>
                  {diagnostics.length === 0 ? (
                    <Badge
                      variant="outline"
                      className="gap-1 text-emerald-500 border-emerald-500/40"
                    >
                      <CheckCircle2 className="size-3" />
                      编译通过
                    </Badge>
                  ) : (
                    <Badge
                      variant="destructive"
                      className="gap-1"
                    >
                      <AlertTriangle className="size-3" />
                      {diagnostics.length} 项错误
                    </Badge>
                  )}
                </div>
                <ScrollArea className="flex-1 min-h-0 p-3">
                  <TsxSandboxPreview
                    config={debouncedPreview}
                    mode="custom"
                    onDiagnostics={setDiagnostics}
                  />
                </ScrollArea>
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="relative flex-1 min-h-0 rounded-lg border border-border overflow-hidden bg-background">
            {loading ? (
              <div className="absolute inset-0 z-10 flex-center bg-background/80">
                <Spin label="正在加载 Monaco 编辑器..." />
              </div>
            ) : null}
            <div
              ref={containerRef}
              className="size-full"
            />
          </div>
          {globalCssIssues.length > 0 ? (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertDescription className="space-y-0.5 text-xs">
                {globalCssIssues.map((issue) => (
                  <div key={issue}>{issue}</div>
                ))}
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
      )}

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
          disabled={quota.exceeded || (config.mode === 'global-css' && globalCssIssues.length > 0)}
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
      <DialogContent className="sm:max-w-6xl h-[86vh] flex flex-col p-4 gap-3">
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
