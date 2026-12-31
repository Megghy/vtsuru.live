import { ArrowDown, ArrowUp, Copy, Layers, Pencil, PlusCircle, Trash2 } from 'lucide-vue-next'
import { computed, h, inject, ref } from 'vue'

import { BLOCK_LIBRARY, createBlockNode } from '@/domains/user-page/block/registry'
import type { BlockLayoutSlot, BlockNode, BlockType, PageLayoutConfig } from '@/domains/user-page/block/schema'
import { usePersistedStorage } from '@/shared/storage/persist'
import { useDialog } from '@/shared/utils'

import { USER_PAGE_BLOCK_TEMPLATES_KEY, UserPageEditorKey } from '../../constants'
import { cloneBlockNode, createId, deepCloneJson } from '../../editorHelpers'

export interface MenuOption {
  key: string
  label?: string
  groupLabel?: string
  icon?: () => any
  disabled?: boolean
  children?: MenuOption[]
  type?: 'divider'
  props?: Record<string, any>
}

interface BlockTemplateNodeSpec {
  type: BlockType
  slot?: BlockLayoutSlot
  colSpan?: number
  rowSpan?: number
  props?: Record<string, unknown>
  children?: BlockTemplateNodeSpec[]
}

interface BlockTemplate {
  key: string
  label: string
  description: string
  layout?: PageLayoutConfig
  blocks: BlockTemplateNodeSpec[]
}

export interface PersonalBlockTemplate {
  id: string
  label: string
  blocks: BlockNode[]
}

const blockTemplates: BlockTemplate[] = [
  {
    key: 'live-home',
    label: '直播主页',
    description: '标准直播间名片 + 日程 + 社交入口',
    blocks: [
      { type: 'profile' },
      { type: 'liveStatus' },
      { type: 'featureNav' },
      { type: 'streamSchedule' },
      { type: 'socialLinks' },
      { type: 'footer' },
    ],
  },
  {
    key: 'bento-card',
    label: 'Bento 个人名片',
    description: '大小卡片混排，适合现代个人主页',
    blocks: [
      {
        type: 'layout',
        props: { layout: 'grid', columns: 3, gap: 12, align: 'stretch' },
        children: [
          { type: 'profile', colSpan: 2 },
          { type: 'liveStatus', colSpan: 1, props: { variant: 'compact' } },
          { type: 'danmakuVote', colSpan: 2, props: { showWhenIdle: true } },
          { type: 'queueStatus', colSpan: 1, props: { compact: true } },
          { type: 'socialLinks', colSpan: 3 },
        ],
      },
      { type: 'featureNav' },
      { type: 'footer' },
    ],
  },
  {
    key: 'sidebar-profile',
    label: '双栏主播名片',
    description: '左侧固定信息名片，右侧独立排布日程、投票与导航',
    layout: { mode: 'sidebar-left', sidebarWidth: 320, sidebarSticky: true, mobileOrder: 'default' },
    blocks: [
      { type: 'profile', slot: 'aside' },
      { type: 'liveStatus', slot: 'aside', props: { variant: 'compact' } },
      { type: 'socialLinks', slot: 'aside' },
      { type: 'featureNav', slot: 'main' },
      { type: 'streamSchedule', slot: 'main' },
      { type: 'danmakuVote', slot: 'main', props: { showWhenIdle: true } },
      { type: 'footer', slot: 'main' },
    ],
  },
  {
    key: 'banner-bento',
    label: '通栏头部 + 双栏混排',
    description: '顶部通栏展示名片，下方侧栏与非等分网格双栏呼应',
    layout: { mode: 'banner-sidebar-left', sidebarWidth: 300, sidebarSticky: true, mobileOrder: 'main-first' },
    blocks: [
      { type: 'profile', slot: 'banner' },
      { type: 'liveStatus', slot: 'aside', props: { variant: 'compact' } },
      { type: 'queueStatus', slot: 'aside', props: { compact: true } },
      { type: 'socialLinks', slot: 'aside' },
      {
        type: 'layout',
        slot: 'main',
        props: { layout: 'grid', columnTemplate: '2:1', columns: 2, gap: 12, align: 'stretch' },
        children: [
          { type: 'danmakuVote', props: { showWhenIdle: true } },
          { type: 'countdown' },
        ],
      },
      { type: 'videoList', slot: 'main' },
      { type: 'footer', slot: 'main' },
    ],
  },
  {
    key: 'page-bento',
    label: '整页 Bento 网格',
    description: '全页自由跨列网格，可直接调节各卡片跨度',
    layout: { mode: 'bento', columns: 4, gap: 16 },
    blocks: [
      { type: 'profile', colSpan: 3 },
      { type: 'liveStatus', colSpan: 1, props: { variant: 'compact' } },
      { type: 'danmakuVote', colSpan: 2, props: { showWhenIdle: true } },
      { type: 'streamSchedule', colSpan: 2 },
      { type: 'socialLinks', colSpan: 4 },
      { type: 'footer', colSpan: 4 },
    ],
  },
  {
    key: 'oc-commission',
    label: '约稿与人设站',
    description: 'OC 设定集 + 价目表 + 语音按钮',
    blocks: [
      { type: 'profile' },
      { type: 'ocProfile' },
      { type: 'commission' },
      { type: 'voiceBoard' },
      { type: 'footer' },
    ],
  },
  {
    key: 'portfolio',
    label: '作品展示',
    description: '图集 + 视频列表作品主页',
    blocks: [
      { type: 'profile' },
      { type: 'heading', props: { text: '作品展示', level: 2 } },
      { type: 'imageGallery' },
      { type: 'videoList' },
      { type: 'footer' },
    ],
  },
  {
    key: 'schedule',
    label: '直播日程',
    description: '本周安排 + 活动倒计时',
    blocks: [
      { type: 'heading', props: { text: '近期直播安排', level: 1 } },
      { type: 'streamSchedule' },
      { type: 'countdown' },
      { type: 'footer' },
    ],
  },
]

const blockGroups = [
  {
    key: 'live',
    label: '直播与互动',
    types: [
      'liveStatus',
      'danmakuVote',
      'queueStatus',
      'streamSchedule',
      'songList',
      'nowPlaying',
      'checkInRanking',
      'liveStats',
      'vstockTicker',
      'danmakuRanking',
      'medalRanking',
      'guardList',
      'songRanking',
      'giftCatalog',
      'featuredGoods',
      'videoCollect',
    ],
  },
  {
    key: 'profile',
    label: '资料与人设',
    types: ['profile', 'ocProfile', 'biliInfo', 'tags', 'milestone', 'faq', 'quote'],
  },
  {
    key: 'content',
    label: '内容与媒体',
    types: [
      'cardList',
      'videoList',
      'biliVideos',
      'biliDynamics',
      'embed',
      'image',
      'imageGallery',
      'musicPlayer',
      'voiceBoard',
      'qrcode',
    ],
  },
  {
    key: 'social',
    label: '社交与合作',
    types: [
      'featureNav',
      'sectionNav',
      'socialLinks',
      'links',
      'button',
      'buttons',
      'commission',
      'supporter',
      'feedback',
    ],
  },
  {
    key: 'base',
    label: '布局与基础',
    types: [
      'layout',
      'heading',
      'text',
      'richText',
      'customHtml',
      'alert',
      'marquee',
      'countdown',
      'divider',
      'spacer',
      'footer',
    ],
  },
] as const

function createBlockOption(item: (typeof BLOCK_LIBRARY)[number]): MenuOption {
  return {
    label: item.label,
    key: item.type,
    icon: item.icon ? () => h(item.icon, { class: 'size-3.5' }) : undefined,
  }
}

function createGroupLabel(label: string, key: string): MenuOption {
  return {
    key: `divider:${key}`,
    label,
    groupLabel: label,
    disabled: true,
  }
}

function materializeTemplateSpec(spec: BlockTemplateNodeSpec): BlockNode {
  const node = createBlockNode(spec.type, createId())
  if (spec.slot) node.slot = spec.slot
  if (spec.colSpan && spec.colSpan > 1) node.colSpan = spec.colSpan
  if (spec.rowSpan && spec.rowSpan > 1) node.rowSpan = spec.rowSpan
  const baseProps = (node.props as Record<string, unknown>) ?? {}
  const nextProps: Record<string, unknown> = spec.props ? { ...baseProps, ...spec.props } : baseProps
  if (spec.type === 'layout' && Array.isArray(spec.children)) {
    nextProps.children = spec.children.map(materializeTemplateSpec)
  }
  node.props = nextProps
  return node
}

export function useBlockManagerLibrary() {
  const editor = inject(UserPageEditorKey)
  if (!editor) throw new Error('UserPageEditor context is missing')
  const dialog = useDialog()
  const showAddMenu = ref(false)
  const blockSearch = ref('')
  const blockTypeSet = new Set<string>(BLOCK_LIBRARY.map((item) => item.type))
  const personalTemplates = usePersistedStorage<PersonalBlockTemplate[]>(USER_PAGE_BLOCK_TEMPLATES_KEY, [])

  const presetTemplates = computed(() => blockTemplates)
  const templateOptions = computed(() => [
    ...blockTemplates.map((template) => ({ label: template.label, description: template.description, key: template.key })),
    ...personalTemplates.value.map((template) => ({
      label: template.label,
      description: `个人模板 · ${template.blocks.length} 个区块`,
      key: `personal:${template.id}`,
      personalId: template.id,
    })),
  ])

  const filteredLibrary = computed(() => {
    const query = blockSearch.value.trim().toLocaleLowerCase()
    if (!query) return BLOCK_LIBRARY
    return BLOCK_LIBRARY.filter((item) =>
      [item.label, item.type, ...item.keywords].some((term) => term.toLocaleLowerCase().includes(query)),
    )
  })

  const addBlockOptions = computed<MenuOption[]>(() => {
    const available = new Map(filteredLibrary.value.map((item) => [item.type, item]))
    const options: MenuOption[] = []
    const used = new Set<BlockType>()

    for (const group of blockGroups) {
      const items = group.types.flatMap((type) => {
        const item = available.get(type as BlockType)
        if (!item) return []
        used.add(item.type)
        return createBlockOption(item)
      })
      if (!items.length) continue
      options.push(createGroupLabel(group.label, group.key), ...items)
    }

    const rest = filteredLibrary.value
      .filter((item) => !used.has(item.type))
      .toSorted((a, b) => a.label.localeCompare(b.label))
    if (rest.length) options.push(createGroupLabel('其他', 'rest'), ...rest.map(createBlockOption))
    return options
  })

  const moveTargets = computed<MenuOption[]>(() => {
    const layouts: MenuOption[] = []
    const visit = (blocks: BlockNode[]) =>
      blocks.forEach((block) => {
        if (block.type !== 'layout') return
        layouts.push({ label: `移入 ${block.name?.trim() || '布局容器'}`, key: `move-to:${block.id}` })
        const props = block.props as { children?: BlockNode[] } | undefined
        if (Array.isArray(props?.children)) visit(props.children)
      })
    visit(editor.currentProject.value?.blocks ?? [])
    return [{ label: '页面顶部', key: 'move-to:top' }, { label: '页面底部', key: 'move-to:bottom' }, ...layouts]
  })

  const blockActionOptions = computed<MenuOption[]>(() => [
    { label: '上移', key: 'move-up', icon: () => h(ArrowUp, { class: 'size-3.5' }) },
    { label: '下移', key: 'move-down', icon: () => h(ArrowDown, { class: 'size-3.5' }) },
    {
      label: '移动到',
      key: 'move-to',
      children: moveTargets.value,
      icon: () => h(Layers, { class: 'size-3.5' }),
    },
    { type: 'divider', key: 'movement-divider' },
    { label: '重命名', key: 'rename', icon: () => h(Pencil, { class: 'size-3.5' }) },
    { label: '复制', key: 'copy', icon: () => h(Copy, { class: 'size-3.5' }) },
    {
      label: '粘贴到下方',
      key: 'paste-after',
      disabled: editor.getClipboardBlocksCount() === 0,
      icon: () => h(PlusCircle, { class: 'size-3.5' }),
    },
    { type: 'divider', key: 'duplicate-divider' },
    { label: '在上方插入副本', key: 'dup-up', icon: () => h(PlusCircle, { class: 'size-3.5' }) },
    { label: '在下方插入副本', key: 'dup-down', icon: () => h(PlusCircle, { class: 'size-3.5' }) },
    { type: 'divider', key: 'layout-divider' },
    { label: '解散分组 - 仅布局', key: 'ungroup', icon: () => h(Layers, { class: 'size-3.5' }) },
    { type: 'divider', key: 'delete-divider' },
    {
      label: '删除区块',
      key: 'delete',
      icon: () => h(Trash2, { class: 'size-3.5 text-destructive' }),
      props: { class: 'text-destructive' },
    },
  ])

  function createTemplateNodes(key: string) {
    if (key.startsWith('personal:')) {
      const template = personalTemplates.value.find((item) => item.id === key.slice(9))
      return template ? { label: template.label, layout: undefined, nodes: template.blocks.map(cloneBlockNode) } : null
    }
    const template = blockTemplates.find((item) => item.key === key)
    if (!template) return null
    const nodes = template.blocks.map(materializeTemplateSpec)
    return { label: template.label, layout: template.layout ? deepCloneJson(template.layout) : undefined, nodes }
  }

  function applyTemplate(key: string, replace: boolean) {
    const template = createTemplateNodes(key)
    const project = editor.currentProject.value
    if (!template || !project) return
    const wasEmpty = project.blocks.length === 0
    editor.batchHistory(() => {
      if (replace) {
        project.blocks = template.nodes
        if (template.layout) project.layout = template.layout
        else delete project.layout
      } else {
        project.blocks.push(...template.nodes)
        if (wasEmpty && template.layout) project.layout = template.layout
      }
      editor.selectedBlockIds.value = template.nodes.map((node) => node.id)
    })
    editor.message.success(`${replace ? '已替换为' : '已追加'}“${template.label}”模板`)
  }

  function insertTemplate(key: string) {
    const project = editor.currentProject.value
    if (!project) return
    if (!project.blocks.length) {
      applyTemplate(key, false)
      return
    }
    dialog.warning({
      title: '应用起始模板',
      content: '当前页面已有区块，请选择追加模板内容或替换当前页面。',
      positiveText: '追加',
      negativeText: '替换',
      onPositiveClick: () => applyTemplate(key, false),
      onNegativeClick: () => applyTemplate(key, true),
    })
  }

  function handleAddBlockMenuSelect(key: string) {
    if (!blockTypeSet.has(key)) return
    showAddMenu.value = false
    const selected = editor.selectedBlock.value
    if (selected?.type !== 'layout') {
      editor.addBlock(key as BlockType)
      return
    }
    dialog.info({
      title: '添加到布局附近',
      content: '将新区块加入当前布局，或插入到布局下方。',
      positiveText: '加入布局',
      negativeText: '插到下方',
      onPositiveClick: () => editor.addBlock(key as BlockType, 'inside'),
      onNegativeClick: () => editor.addBlock(key as BlockType, 'after'),
    })
  }

  function saveSelectionAsTemplate() {
    const blocks = editor.selectedBlocks.value
    if (!blocks.length) return
    const firstName = blocks[0].name?.trim()
    personalTemplates.value.push({
      id: String(Date.now()),
      label: firstName || `个人模板 ${personalTemplates.value.length + 1}`,
      blocks: blocks.map((block) => deepCloneJson(block)),
    })
    editor.message.success(`已保存 ${blocks.length} 个区块为个人模板`)
  }

  function renamePersonalTemplate(id: string, nextLabel: string) {
    const trimmed = nextLabel.trim()
    if (!trimmed) return
    const target = personalTemplates.value.find((item) => item.id === id)
    if (!target) return
    target.label = trimmed.slice(0, 40)
    editor.message.success('已更新个人模板名称')
  }

  function deletePersonalTemplate(id: string) {
    const idx = personalTemplates.value.findIndex((item) => item.id === id)
    if (idx < 0) return
    personalTemplates.value.splice(idx, 1)
    editor.message.success('已删除个人模板')
  }

  return {
    showAddMenu,
    blockSearch,
    presetTemplates,
    personalTemplates,
    templateOptions,
    addBlockOptions,
    blockActionOptions,
    insertTemplate,
    handleAddBlockMenuSelect,
    saveSelectionAsTemplate,
    renamePersonalTemplate,
    deletePersonalTemplate,
  }
}
