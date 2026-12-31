import type * as monaco from 'monaco-editor'

import type { APIFileModel } from '@/api/generated/model'
import { CUSTOM_HTML_ALLOWED_IMPORTS, type CustomHtmlAsset } from '@/domains/user-page/block/customHtmlContract'

export const THEME_VARIABLES = [
  '--foreground',
  '--muted-foreground',
  '--background',
  '--popover',
  '--card',
  '--card-foreground',
  '--secondary',
  '--secondary-foreground',
  '--muted',
  '--accent',
  '--accent-foreground',
  '--border',
  '--input',
  '--ring',
  '--primary',
  '--primary-readable',
  '--radius',
  '--border-width',
  '--border-style',
  '--ui-border-width',
  '--ui-border-style',
  '--ui-shadow',
  '--vtsuru-page-font-family',
  '--vtsuru-page-spacing',
  '--vtsuru-page-max-width',
]

export const PUBLIC_CSS_SELECTORS = [
  { label: '[data-vtsuru-part="header"]', detail: '主播页顶部导航栏' },
  { label: '[data-vtsuru-part="sidebar"]', detail: '经典模式左侧导航栏' },
  { label: '[data-vtsuru-part="nav"]', detail: '顶栏模式导航列表' },
  { label: '[data-vtsuru-part="dock"]', detail: '悬浮 Dock / 任务栏导航' },
  { label: '[data-vtsuru-part="content"]', detail: '主内容区容器' },
  { label: '[data-vtsuru-page="home"]', detail: '仅在主播主页生效' },
  { label: '[data-vtsuru-page="song-list"]', detail: '仅在歌单子页生效' },
  { label: '[data-vtsuru-page="schedule"]', detail: '仅在日程子页生效' },
  { label: '[data-vtsuru-page="question-box"]', detail: '仅在提问箱子页生效' },
  { label: '[data-theme="dark"]', detail: '暗色模式生效' },
  { label: '[data-theme="light"]', detail: '亮色模式生效' },
  { label: '[data-vtsuru-live="online"]', detail: '仅在开播状态生效' },
  { label: '[data-block-type="profile"]', detail: '按区块类型选中' },
  { label: '.vtsuru-block-card', detail: '区块卡片表面' },
] as const
const VUE_DIRECTIVES = [
  'v-if',
  'v-else',
  'v-else-if',
  'v-for',
  'v-show',
  'v-model',
  'v-bind',
  'v-on',
  'v-html',
  'v-text',
  'v-slot',
  'v-once',
  'v-memo',
]
export const VTSURU_SDK_GROUPS = [
  { key: 'read', label: '读取数据' },
  { key: 'action', label: '写操作' },
  { key: 'runtime', label: '运行时' },
] as const

export type VtsuruSdkGroup = (typeof VTSURU_SDK_GROUPS)[number]['key']

export const VTSURU_SDK_METHODS = [
  {
    name: 'getContext',
    group: 'read',
    args: '',
    await: true,
    returns: 'Promise<VtsuruPageContext>',
    snippet: 'const ctx = await vtsuru.getContext()',
    doc: '当前主播、公开 B站资料、主题与页面信息。',
  },
  {
    name: 'getSongs',
    group: 'read',
    args: 'filter?',
    await: true,
    returns: 'Promise<{ total, items, languages, tags }>',
    snippet: 'const { items } = await vtsuru.getSongs()',
    doc: '主播歌单，默认最多 50 首，limit 最大 100。',
  },
  {
    name: 'getSongRequestState',
    group: 'read',
    args: '',
    await: true,
    returns: 'Promise<{ songs, setting }>',
    snippet: 'const queue = await vtsuru.getSongRequestState()',
    doc: '当前点歌队列及公开点歌设置。',
  },
  {
    name: 'getSchedule',
    group: 'read',
    args: 'options?',
    await: true,
    returns: 'Promise<{ weeks, reserves, liveRoomUrl }>',
    snippet: 'const schedule = await vtsuru.getSchedule()',
    doc: '主播日程与 B站直播预约。',
  },
  {
    name: 'getCheckInRanking',
    group: 'read',
    args: 'options?',
    await: true,
    returns: 'Promise<{ keyword, totalRanking, monthlyRanking }>',
    snippet: 'const ranking = await vtsuru.getCheckInRanking()',
    doc: '签到排行，count 范围 1 至 100。',
  },
  {
    name: 'getQuestions',
    group: 'read',
    args: 'options?',
    await: true,
    returns: 'Promise<{ tags, questions }>',
    snippet: 'const { questions } = await vtsuru.getQuestions()',
    doc: '公开问答；匿名邮箱与认证身份不会返回。',
  },
  {
    name: 'getPointGoods',
    group: 'read',
    args: '',
    await: true,
    returns: 'Promise<VtsuruPointGood[]>',
    snippet: 'const goods = await vtsuru.getPointGoods()',
    doc: '公开积分商品。',
  },
  {
    name: 'getVideoCollects',
    group: 'read',
    args: '',
    await: true,
    returns: 'Promise<VtsuruVideoCollect[]>',
    snippet: 'const collects = await vtsuru.getVideoCollects()',
    doc: '进行中的视频征集活动。',
  },
  {
    name: 'getLiveStats',
    group: 'read',
    args: '{ days }',
    await: true,
    returns: 'Promise<VtsuruLiveStats>',
    snippet: 'const stats = await vtsuru.getLiveStats({ days: 30 })',
    doc: '直播场次、时长、弹幕总量与收益趋势（按主播隐私设置返回）。',
  },
  {
    name: 'getGuards',
    group: 'read',
    args: '{ limit }',
    await: true,
    returns: 'Promise<VtsuruGuardList>',
    snippet: 'const guards = await vtsuru.getGuards({ limit: 50 })',
    doc: '当前在舰 / 大航海名单与等级人数统计（按主播隐私设置返回）。',
  },
  {
    name: 'getPublicRankings',
    group: 'read',
    args: '{ type, days, limit }',
    await: true,
    returns: 'Promise<VtsuruPublicRankings>',
    snippet: "const ranking = await vtsuru.getPublicRankings({ type: 'danmaku', days: 30, limit: 10 })",
    doc: '弹幕活跃榜（danmaku）、粉丝牌排行（medal）与热歌点播榜（song_request）。',
  },
  {
    name: 'getGiftCatalog',
    group: 'read',
    args: '{ coinType, includeBlindBox }',
    await: true,
    returns: 'Promise<{ enabled: boolean; items: VtsuruGiftItem[] }>',
    snippet: "const catalog = await vtsuru.getGiftCatalog({ coinType: 'all', includeBlindBox: true })",
    doc: '直播间可用礼物目录（按主播隐私设置返回）。',
  },
  {
    name: 'getAssetUrl',
    group: 'read',
    args: 'key',
    await: false,
    returns: 'string | null',
    snippet: "vtsuru.getAssetUrl('file-id')",
    doc: '读取已绑定资源 URL，找不到时返回 null。',
  },
  {
    name: 'requestSong',
    group: 'action',
    args: 'keyOrName',
    await: true,
    returns: "Promise<{ action, message }>",
    snippet: "await vtsuru.requestSong(song.key)",
    doc: '宿主确认后提交网页点歌；仅指令点歌时复制指令。',
  },
  {
    name: 'openQuestionBox',
    group: 'action',
    args: 'defaultTag?',
    await: true,
    returns: 'Promise<void>',
    snippet: 'await vtsuru.openQuestionBox()',
    doc: '打开带验证码的原生提问箱。',
  },
  {
    name: 'navigate',
    group: 'action',
    args: 'target',
    await: true,
    returns: 'Promise<void>',
    snippet: "await vtsuru.navigate('home')",
    doc: '跳转当前主播主页、子页面或指定站内功能。',
  },
  {
    name: 'copyText',
    group: 'action',
    args: 'text',
    await: true,
    returns: 'Promise<boolean>',
    snippet: "await vtsuru.copyText('text')",
    doc: '复制最多 500 字符并展示宿主提示。',
  },
  {
    name: 'toast',
    group: 'action',
    args: 'message, type?',
    await: true,
    returns: 'Promise<void>',
    snippet: "await vtsuru.toast('已完成', 'success')",
    doc: '宿主提示。',
  },
  {
    name: 'onThemeChange',
    group: 'runtime',
    args: 'callback',
    await: false,
    returns: '() => void',
    snippet: 'onUnmounted(vtsuru.onThemeChange((theme) => { /* ... */ }))',
    doc: '监听站点主题变化。',
  },
  {
    name: 'onContextChange',
    group: 'runtime',
    args: 'callback',
    await: false,
    returns: '() => void',
    snippet: 'onUnmounted(vtsuru.onContextChange((ctx) => { /* ... */ }))',
    doc: '监听主播上下文或页面状态变化。',
  },
  {
    name: 'reportHeight',
    group: 'runtime',
    args: 'height',
    await: false,
    returns: 'void',
    snippet: 'vtsuru.reportHeight(document.documentElement.scrollHeight)',
    doc: '通知宿主更新当前沙盒的内容高度。',
  },
] as const

const VTSURU_APIS = VTSURU_SDK_METHODS

type AssetEntry = { key: string; file: APIFileModel }
type Region = 'script' | 'template' | 'style' | 'other'

export function hoverMarkdown(word: string) {
  if (word === 'vtsuru') return '**vtsuru**\n\n沙盒宿主 SDK。在 `<script setup>` 中调用，例如 `await vtsuru.getSongs()`。'
  const api = VTSURU_APIS.find((it) => it.name === word)
  if (api) return `**vtsuru.${api.name}(${api.args})**\n\n${api.doc}`
  if (VUE_DIRECTIVES.includes(word)) return `**${word}**\n\nVue 指令`
  const theme = THEME_VARIABLES.find((v) => v === word || v.slice(2) === word)
  if (theme) return `**${theme}**\n\n主题 CSS 变量，使用 \`var(${theme})\``
  return null
}

export function detectSfcRegion(text: string, offset: number, language?: 'vue' | 'css'): Region {
  if (language === 'css') return 'style'
  const re = /<(script|template|style)\b[^>]*>([\s\S]*?)<\/\1>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(text))) {
    const innerStart = match.index + match[0].indexOf('>') + 1
    if (offset >= innerStart && offset <= innerStart + match[2].length) {
      return match[1].toLowerCase() as Region
    }
  }
  return 'other'
}

function item(
  monacoApi: typeof monaco,
  range: monaco.IRange,
  label: string,
  insertText: string,
  kind: monaco.languages.CompletionItemKind,
  detail: string,
  snippet = false,
): monaco.languages.CompletionItem {
  return {
    label,
    kind,
    insertText,
    detail,
    documentation: detail,
    range,
    insertTextRules: snippet ? monacoApi.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
    sortText: label,
  }
}

function assetEntries(assets: CustomHtmlAsset[], resources: APIFileModel[]): AssetEntry[] {
  const entries = new Map(assets.map((asset) => [asset.key, asset.file]))
  resources.forEach((file) => entries.set(`file-${file.id}`, file))
  return [...entries].map(([key, file]) => ({ key, file }))
}

function assetSuggestions(
  monacoApi: typeof monaco,
  range: monaco.IRange,
  assets: AssetEntry[],
  region: Region,
  prefix: string,
) {
  const bound = /data-vtsuru-asset\s*=\s*["'][^"']*$/.test(prefix)
  return assets.map(({ key, file }) =>
    item(
      monacoApi,
      range,
      `${key} · ${file.name}`,
      bound
        ? key
        : region === 'style'
          ? `var(--vtsuru-asset-${key})`
          : region === 'script'
            ? `vtsuru.getAssetUrl('${key}')`
            : `<img data-vtsuru-asset="${key}" alt="">`,
      monacoApi.languages.CompletionItemKind.File,
      file.path,
    ),
  )
}

function importSuggestions(monacoApi: typeof monaco, range: monaco.IRange, prefix: string) {
  const fromMatch = prefix.match(/\bfrom\s*(['"])([^'"]*)$/)
  if (fromMatch) {
    const quote = fromMatch[1]
    const typed = fromMatch[2]
    return Object.keys(CUSTOM_HTML_ALLOWED_IMPORTS)
      .filter((spec) => spec.startsWith(typed) || spec.includes(typed))
      .map((spec) =>
        item(monacoApi, range, spec, `${spec}${quote}`, monacoApi.languages.CompletionItemKind.Module, '沙盒可用库'),
      )
  }
  return [
    item(
      monacoApi,
      range,
      "import { } from 'vue'",
      "import { $0 } from 'vue'",
      monacoApi.languages.CompletionItemKind.Keyword,
      '从 Vue 导入',
      true,
    ),
    item(
      monacoApi,
      range,
      "import dayjs from 'dayjs'",
      "import dayjs from 'dayjs'",
      monacoApi.languages.CompletionItemKind.Module,
      '日期时间',
      true,
    ),
    item(
      monacoApi,
      range,
      "import { } from '@vueuse/core'",
      "import { $0 } from '@vueuse/core'",
      monacoApi.languages.CompletionItemKind.Module,
      'VueUse 组合式函数',
      true,
    ),
    item(
      monacoApi,
      range,
      "import { } from 'lucide-vue-next'",
      "import { $0 } from 'lucide-vue-next'",
      monacoApi.languages.CompletionItemKind.Module,
      'Lucide 图标组件',
      true,
    ),
  ]
}

function scriptSuggestions(monacoApi: typeof monaco, range: monaco.IRange, prefix: string, assets: AssetEntry[]) {
  if (/\bvtsuru\.\w*$/.test(prefix)) {
    return VTSURU_APIS.map((api) =>
      item(
        monacoApi,
        range,
        api.name,
        `${api.name}(${api.args ? '$0' : ''})`,
        monacoApi.languages.CompletionItemKind.Method,
        api.doc,
        true,
      ),
    )
  }
  if (/getAssetUrl\s*\(\s*['"][^'"]*$/.test(prefix)) return assetSuggestions(monacoApi, range, assets, 'script', prefix)
  if (/\bimport\s*\{[^}]*$/.test(prefix)) return []
  if (/\bfrom\s*['"][^'"]*$/.test(prefix) || /(?:^|\s)i(?:m(?:p(?:o(?:r(?:t)?)?)?)?)?$/.test(prefix))
    return importSuggestions(monacoApi, range, prefix)
  return [
    ...importSuggestions(monacoApi, range, prefix),
    item(monacoApi, range, 'vtsuru', 'vtsuru', monacoApi.languages.CompletionItemKind.Variable, '沙盒宿主 SDK'),
    ...VTSURU_APIS.map((api) =>
      item(
        monacoApi,
        range,
        `vtsuru.${api.name}`,
        `${api.await ? 'await ' : ''}vtsuru.${api.name}(${api.args ? '$0' : ''})`,
        monacoApi.languages.CompletionItemKind.Method,
        api.doc,
        true,
      ),
    ),
  ]
}

function templateSuggestions(monacoApi: typeof monaco, range: monaco.IRange, prefix: string, assets: AssetEntry[]) {
  if (/data-vtsuru-asset\s*=\s*["'][^"']*$/.test(prefix)) return assetSuggestions(monacoApi, range, assets, 'template', prefix)
  return [
    ...VUE_DIRECTIVES.map((name) =>
      item(monacoApi, range, name, name, monacoApi.languages.CompletionItemKind.Keyword, 'Vue 指令'),
    ),
    item(
      monacoApi,
      range,
      'data-vtsuru-asset',
      'data-vtsuru-asset="${1:file-id}"',
      monacoApi.languages.CompletionItemKind.Property,
      '绑定已上传图片',
      true,
    ),
    ...assetSuggestions(monacoApi, range, assets, 'template', prefix),
  ]
}

function styleSuggestions(monacoApi: typeof monaco, range: monaco.IRange, assets: AssetEntry[], isGlobalCss: boolean) {
  return [
    ...(isGlobalCss
      ? PUBLIC_CSS_SELECTORS.map((entry) =>
          item(
            monacoApi,
            range,
            entry.label,
            entry.label,
            monacoApi.languages.CompletionItemKind.Snippet,
            entry.detail,
          ),
        )
      : []),
    ...THEME_VARIABLES.map((variable) =>
      item(
        monacoApi,
        range,
        variable,
        `var(${variable})`,
        monacoApi.languages.CompletionItemKind.Variable,
        '主题变量',
      ),
    ),
    ...assetSuggestions(monacoApi, range, assets, 'style', ''),
  ]
}

export function registerCustomHtmlEditorProviders(
  monacoApi: typeof monaco,
  language: 'vue' | 'css',
  getContext: () => {
    language?: 'vue' | 'css'
    assets: CustomHtmlAsset[]
    resources: APIFileModel[]
  },
) {
  const wordRange = (model: monaco.editor.ITextModel, position: monaco.Position) => {
    const word = model.getWordUntilPosition(position)
    return new monacoApi.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn)
  }
  const regionAt = (model: monaco.editor.ITextModel, position: monaco.Position) =>
    detectSfcRegion(model.getValue(), model.getOffsetAt(position), getContext().language)

  return [
    monacoApi.languages.registerCompletionItemProvider(language, {
      triggerCharacters: ['.', '"', "'", '-', 'v', '@', ' ', '('],
      provideCompletionItems(model, position) {
        if (model.getLanguageId() !== language) return { suggestions: [] }
        const range = wordRange(model, position)
        const region = regionAt(model, position)
        const prefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1)
        const assets = assetEntries(getContext().assets, getContext().resources)
        const suggestions =
          region === 'style'
            ? styleSuggestions(monacoApi, range, assets, language === 'css')
            : region === 'script'
              ? scriptSuggestions(monacoApi, range, prefix, assets)
              : templateSuggestions(monacoApi, range, prefix, assets)
        return { suggestions }
      },
    }),
    monacoApi.languages.registerHoverProvider(language, {
      provideHover(model, position) {
        if (model.getLanguageId() !== language) return null
        const word = model.getWordAtPosition(position)?.word
        const text = word ? hoverMarkdown(word) : null
        return text ? { contents: [{ value: text }] } : null
      },
    }),
    monacoApi.languages.registerSignatureHelpProvider(language, {
      signatureHelpTriggerCharacters: ['(', ','],
      provideSignatureHelp(model, position) {
        if (model.getLanguageId() !== language) return null
        const prefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1)
        const match = prefix.match(/vtsuru\.(\w+)\s*\($/)
        const api = VTSURU_APIS.find((it) => it.name === match?.[1])
        if (!api) return null
        return {
          dispose() {},
          value: {
            activeSignature: 0,
            activeParameter: 0,
            signatures: [
              {
                label: `vtsuru.${api.name}(${api.args})`,
                documentation: api.doc,
                parameters: api.args ? [{ label: api.args }] : [],
              },
            ],
          },
        }
      },
    }),
  ]
}
