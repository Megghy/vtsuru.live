<script setup lang="ts">
import type { Extensions } from '@tiptap/core'
import Image from '@tiptap/extension-image'
import TextAlign from '@tiptap/extension-text-align'
import { TextStyleKit } from '@tiptap/extension-text-style'
import { CharacterCount, Placeholder } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Code,
  Code2,
  Eraser,
  Heading,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Palette,
  Quote,
  Redo2,
  Strikethrough,
  Type,
  Underline as UnderlineIcon,
  Undo2,
  WrapText,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Separator } from '@/shared/ui/separator'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { getUserErrorMessage, toast } from '@/shared/utils'

export interface RichTextUploadResult {
  src: string
  alt?: string
}

const props = withDefaults(
  defineProps<{
    profile?: 'forum' | 'page-block'
    placeholder?: string
    maxLength?: number
    minHeight?: string
    maxHeight?: string
    disabled?: boolean
    ariaLabel?: string
    uploadImage?: (file: File) => Promise<RichTextUploadResult>
    maxImageSizeBytes?: number
    multipleImages?: boolean
  }>(),
  {
    profile: 'forum',
    placeholder: '请输入内容...',
    maxLength: 10000,
    minHeight: '180px',
    maxHeight: '420px',
    disabled: false,
    ariaLabel: '富文本正文',
    uploadImage: undefined,
    maxImageSizeBytes: 10 * 1024 * 1024,
    multipleImages: false,
  },
)

const emit = defineEmits<{
  uploadingChange: [uploading: boolean]
}>()

const modelValue = defineModel<string>({ default: '' })

const TEXT_COLORS = [
  '#000000',
  '#111827',
  '#374151',
  '#6b7280',
  '#9ca3af',
  '#ffffff',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#a855f7',
  '#ec4899',
] as const

const BG_COLORS = [
  '#ffffff',
  '#f3f4f6',
  '#e5e7eb',
  '#111827',
  '#000000',
  '#fee2e2',
  '#ffedd5',
  '#fef3c7',
  '#dcfce7',
  '#cffafe',
  '#dbeafe',
  '#f3e8ff',
  '#fce7f3',
] as const

const FONT_SIZES = ['12px', '14px', '16px', '18px', '20px', '24px', '32px'] as const
const LINE_HEIGHTS = ['1', '1.4', '1.6', '1.8', '2', '2.2'] as const

const isPageBlock = computed(() => props.profile === 'page-block')
const headingLevels = computed(() => (isPageBlock.value ? ([1, 2, 3, 4] as const) : ([2, 3] as const)))

const fileInputRef = ref<HTMLInputElement | null>(null)
const uploadingCount = ref(0)
const isUploading = computed(() => uploadingCount.value > 0)

const linkDialogOpen = ref(false)
const linkUrl = ref('')
const textColorOpen = ref(false)
const bgColorOpen = ref(false)

watch(isUploading, (val) => {
  emit('uploadingChange', val)
})

function buildExtensions(): Extensions {
  const extensions: Extensions = [
    StarterKit.configure({
      heading: {
        levels: isPageBlock.value ? [1, 2, 3, 4] : [2, 3],
      },
      link: {
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      },
    }),
    Image.configure({
      inline: false,
      allowBase64: false,
    }),
    TextAlign.configure({
      types: ['heading', 'paragraph'],
    }),
    Placeholder.configure({
      placeholder: props.placeholder,
    }),
    CharacterCount.configure(props.maxLength > 0 ? { limit: props.maxLength } : {}),
  ]

  if (isPageBlock.value) {
    extensions.push(
      TextStyleKit.configure({
        fontFamily: false,
      }),
    )
  }

  return extensions
}

async function uploadAndInsertFiles(files: File[]) {
  const ed = editor.value
  if (!props.uploadImage || !ed || ed.isDestroyed || props.disabled) return

  const imageFiles = files.filter((file) => file.type.startsWith('image/'))
  if (imageFiles.length === 0) {
    toast.error('请选择图片文件')
    return
  }

  const targetFiles = props.multipleImages ? imageFiles : imageFiles.slice(0, 1)
  const limitMb = Math.round(props.maxImageSizeBytes / (1024 * 1024))

  for (const file of targetFiles) {
    if (file.size > props.maxImageSizeBytes) {
      toast.error(`图片「${file.name}」超过 ${limitMb} MB 限制`)
      continue
    }
    uploadingCount.value += 1
    try {
      const uploaded = await props.uploadImage(file)
      if (!ed.isDestroyed && uploaded.src) {
        ed.chain()
          .focus()
          .setImage({ src: uploaded.src, alt: uploaded.alt ?? file.name })
          .run()
      }
    } catch (e) {
      toast.error(getUserErrorMessage(e, '图片上传失败'))
    } finally {
      uploadingCount.value = Math.max(0, uploadingCount.value - 1)
    }
  }
}

const editor = useEditor({
  content: modelValue.value,
  editable: !props.disabled,
  extensions: buildExtensions(),
  editorProps: {
    attributes: {
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': props.ariaLabel,
      class: 'rich-text-editor-content outline-none',
    },
    handlePaste: (_view, event) => {
      if (!props.uploadImage || props.disabled) return false
      const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
      if (files.length === 0) return false
      event.preventDefault()
      void uploadAndInsertFiles(files)
      return true
    },
    handleDrop: (_view, event, _slice, moved) => {
      if (moved || !props.uploadImage || props.disabled) return false
      const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'))
      if (files.length === 0) return false
      event.preventDefault()
      void uploadAndInsertFiles(files)
      return true
    },
  },
  onUpdate: ({ editor: ed }) => {
    const nextHtml = ed.isEmpty ? '' : ed.getHTML()
    if (nextHtml !== modelValue.value) {
      modelValue.value = nextHtml
    }
  },
})

watch(
  () => modelValue.value,
  (nextValue) => {
    const ed = editor.value
    if (!ed || ed.isDestroyed) return
    const currentHtml = ed.isEmpty ? '' : ed.getHTML()
    if (currentHtml !== nextValue) {
      ed.commands.setContent(nextValue || '', { emitUpdate: false })
    }
  },
)

watch(
  () => props.disabled,
  (disabled) => {
    const ed = editor.value
    if (ed && !ed.isDestroyed) {
      ed.setEditable(!disabled)
    }
  },
)

onBeforeUnmount(() => {
  editor.value?.destroy()
})

const charCount = computed(() => editor.value?.storage.characterCount?.characters() ?? 0)
const isNearLimit = computed(() => props.maxLength > 0 && charCount.value >= props.maxLength)

const currentHeadingLabel = computed(() => {
  const ed = editor.value
  if (!ed) return '正文'
  for (const level of headingLevels.value) {
    if (ed.isActive('heading', { level })) return `H${level}`
  }
  return '正文'
})

const currentTextColor = computed(() => {
  const color = editor.value?.getAttributes('textStyle')?.color
  return typeof color === 'string' ? color : ''
})

const currentBgColor = computed(() => {
  const color = editor.value?.getAttributes('textStyle')?.backgroundColor
  return typeof color === 'string' ? color : ''
})

const currentFontSize = computed(() => {
  const size = editor.value?.getAttributes('textStyle')?.fontSize
  return typeof size === 'string' ? size : ''
})

const currentLineHeight = computed(() => {
  const lh = editor.value?.getAttributes('textStyle')?.lineHeight
  return typeof lh === 'string' ? lh : ''
})

function openLinkDialog() {
  const ed = editor.value
  if (!ed) return
  const existing = ed.getAttributes('link')?.href
  linkUrl.value = typeof existing === 'string' ? existing : ''
  linkDialogOpen.value = true
}

function confirmLink() {
  const ed = editor.value
  if (!ed) return
  const trimmed = linkUrl.value.trim()
  if (!trimmed) {
    ed.chain().focus().extendMarkRange('link').unsetLink().run()
  } else {
    const normalized = /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/') ? trimmed : `https://${trimmed}`
    ed.chain().focus().extendMarkRange('link').setLink({ href: normalized }).run()
  }
  linkDialogOpen.value = false
}

function triggerImagePicker() {
  fileInputRef.value?.click()
}

function handleFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length > 0) {
    void uploadAndInsertFiles(files)
  }
}

function applyTextColor(color: string | null) {
  const ed = editor.value
  if (!ed) return
  if (color) ed.chain().focus().setColor(color).run()
  else ed.chain().focus().unsetColor().run()
  textColorOpen.value = false
}

function applyBgColor(color: string | null) {
  const ed = editor.value
  if (!ed) return
  if (color) ed.chain().focus().setBackgroundColor(color).run()
  else ed.chain().focus().unsetBackgroundColor().run()
  bgColorOpen.value = false
}

function applyFontSize(size: string | null) {
  const ed = editor.value
  if (!ed) return
  if (size) ed.chain().focus().setFontSize(size).run()
  else ed.chain().focus().unsetFontSize().run()
}

function applyLineHeight(lh: string | null) {
  const ed = editor.value
  if (!ed) return
  if (lh) ed.chain().focus().setLineHeight(lh).run()
  else ed.chain().focus().unsetLineHeight().run()
}

function clearFormatting() {
  const ed = editor.value
  if (!ed) return
  ed.chain().focus().clearNodes().unsetAllMarks().run()
}

function getText() {
  return editor.value?.getText() ?? ''
}

function getHtml() {
  const ed = editor.value
  if (!ed || ed.isEmpty) return ''
  return ed.getHTML()
}

function isEmpty() {
  return editor.value?.isEmpty ?? true
}

function hasImage() {
  return getHtml().includes('<img')
}

function focus() {
  editor.value?.commands.focus()
}

defineExpose({
  getText,
  getHtml,
  isEmpty,
  hasImage,
  focus,
})
</script>

<template>
  <div
    class="flex min-w-0 flex-col overflow-hidden rounded-[var(--radius)] border border-input bg-card text-foreground focus-within:ring-2 focus-within:ring-ring/40"
    :class="{ 'opacity-60 pointer-events-none': disabled }"
  >
    <input
      v-if="uploadImage"
      ref="fileInputRef"
      type="file"
      accept="image/*"
      :multiple="multipleImages"
      class="sr-only"
      tabindex="-1"
      aria-label="选择图片文件"
      @change="handleFileInputChange"
    >

    <div
      v-if="editor"
      class="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/40 px-1.5 py-1"
      role="toolbar"
      aria-label="富文本格式工具栏"
    >
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <span class="inline-flex">
            <SimpleTooltip content="段落与标题">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                class="gap-1 px-1.5"
                aria-label="段落与标题"
              >
                <Heading class="size-3.5" />
                <span class="text-[11px] font-medium">{{ currentHeadingLabel }}</span>
                <ChevronDown class="size-3 opacity-60" />
              </Button>
            </SimpleTooltip>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem @select="editor.chain().focus().setParagraph().run()">
            正文
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            v-for="level in headingLevels"
            :key="level"
            @select="editor.chain().focus().toggleHeading({ level }).run()"
          >
            标题 {{ level }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Separator
        orientation="vertical"
        class="mx-0.5 h-4"
      />

      <SimpleTooltip content="加粗">
        <Button
          type="button"
          :variant="editor.isActive('bold') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="加粗"
          @click="editor.chain().focus().toggleBold().run()"
        >
          <Bold class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="斜体">
        <Button
          type="button"
          :variant="editor.isActive('italic') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="斜体"
          @click="editor.chain().focus().toggleItalic().run()"
        >
          <Italic class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="下划线">
        <Button
          type="button"
          :variant="editor.isActive('underline') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="下划线"
          @click="editor.chain().focus().toggleUnderline().run()"
        >
          <UnderlineIcon class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="删除线">
        <Button
          type="button"
          :variant="editor.isActive('strike') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="删除线"
          @click="editor.chain().focus().toggleStrike().run()"
        >
          <Strikethrough class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="行内代码">
        <Button
          type="button"
          :variant="editor.isActive('code') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="行内代码"
          @click="editor.chain().focus().toggleCode().run()"
        >
          <Code class="size-3.5" />
        </Button>
      </SimpleTooltip>

      <template v-if="isPageBlock">
        <Separator
          orientation="vertical"
          class="mx-0.5 h-4"
        />

        <Popover v-model:open="textColorOpen">
          <PopoverTrigger as-child>
            <span class="inline-flex">
              <SimpleTooltip content="文字颜色">
                <Button
                  type="button"
                  :variant="currentTextColor ? 'secondary' : 'ghost'"
                  size="icon-xs"
                  aria-label="文字颜色"
                >
                  <Palette class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </span>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            class="w-48 bg-card p-2 shadow-lg"
          >
            <div class="grid grid-cols-7 gap-1.5">
              <button
                v-for="color in TEXT_COLORS"
                :key="color"
                type="button"
                class="size-5 rounded border border-border cursor-pointer transition-transform hover:scale-110"
                :class="{ 'ring-2 ring-primary ring-offset-1': currentTextColor.toLowerCase() === color }"
                :style="{ backgroundColor: color }"
                :aria-label="`文字颜色 ${color}`"
                @click="applyTextColor(color)"
              />
            </div>
            <div class="mt-2 flex justify-end border-t border-border pt-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                @click="applyTextColor(null)"
              >
                恢复默认
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        <Popover v-model:open="bgColorOpen">
          <PopoverTrigger as-child>
            <span class="inline-flex">
              <SimpleTooltip content="背景高亮">
                <Button
                  type="button"
                  :variant="currentBgColor ? 'secondary' : 'ghost'"
                  size="icon-xs"
                  aria-label="背景高亮"
                >
                  <Highlighter class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </span>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            class="w-48 bg-card p-2 shadow-lg"
          >
            <div class="grid grid-cols-7 gap-1.5">
              <button
                v-for="color in BG_COLORS"
                :key="color"
                type="button"
                class="size-5 rounded border border-border cursor-pointer transition-transform hover:scale-110"
                :class="{ 'ring-2 ring-primary ring-offset-1': currentBgColor.toLowerCase() === color }"
                :style="{ backgroundColor: color }"
                :aria-label="`背景色 ${color}`"
                @click="applyBgColor(color)"
              />
            </div>
            <div class="mt-2 flex justify-end border-t border-border pt-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                @click="applyBgColor(null)"
              >
                清除背景
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <span class="inline-flex">
              <SimpleTooltip content="字号">
                <Button
                  type="button"
                  :variant="currentFontSize ? 'secondary' : 'ghost'"
                  size="icon-xs"
                  aria-label="字号"
                >
                  <Type class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem @select="applyFontSize(null)">
              默认字号
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              v-for="size in FONT_SIZES"
              :key="size"
              @select="applyFontSize(size)"
            >
              <span :class="{ 'font-semibold text-primary': currentFontSize === size }">{{ size }}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <span class="inline-flex">
              <SimpleTooltip content="行高">
                <Button
                  type="button"
                  :variant="currentLineHeight ? 'secondary' : 'ghost'"
                  size="icon-xs"
                  aria-label="行高"
                >
                  <WrapText class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem @select="applyLineHeight(null)">
              默认行高
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              v-for="lh in LINE_HEIGHTS"
              :key="lh"
              @select="applyLineHeight(lh)"
            >
              <span :class="{ 'font-semibold text-primary': currentLineHeight === lh }">{{ lh }}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </template>

      <Separator
        orientation="vertical"
        class="mx-0.5 h-4"
      />

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <span class="inline-flex">
            <SimpleTooltip content="对齐方式">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="对齐方式"
              >
                <AlignCenter
                  v-if="editor.isActive({ textAlign: 'center' })"
                  class="size-3.5"
                />
                <AlignRight
                  v-else-if="editor.isActive({ textAlign: 'right' })"
                  class="size-3.5"
                />
                <AlignJustify
                  v-else-if="editor.isActive({ textAlign: 'justify' })"
                  class="size-3.5"
                />
                <AlignLeft
                  v-else
                  class="size-3.5"
                />
              </Button>
            </SimpleTooltip>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem @select="editor.chain().focus().setTextAlign('left').run()">
            <AlignLeft class="size-3.5" />
            左对齐
          </DropdownMenuItem>
          <DropdownMenuItem @select="editor.chain().focus().setTextAlign('center').run()">
            <AlignCenter class="size-3.5" />
            居中对齐
          </DropdownMenuItem>
          <DropdownMenuItem @select="editor.chain().focus().setTextAlign('right').run()">
            <AlignRight class="size-3.5" />
            右对齐
          </DropdownMenuItem>
          <DropdownMenuItem @select="editor.chain().focus().setTextAlign('justify').run()">
            <AlignJustify class="size-3.5" />
            两端对齐
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SimpleTooltip content="无序列表">
        <Button
          type="button"
          :variant="editor.isActive('bulletList') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="无序列表"
          @click="editor.chain().focus().toggleBulletList().run()"
        >
          <List class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="有序列表">
        <Button
          type="button"
          :variant="editor.isActive('orderedList') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="有序列表"
          @click="editor.chain().focus().toggleOrderedList().run()"
        >
          <ListOrdered class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="引用">
        <Button
          type="button"
          :variant="editor.isActive('blockquote') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="引用"
          @click="editor.chain().focus().toggleBlockquote().run()"
        >
          <Quote class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip
        v-if="!isPageBlock"
        content="代码块"
      >
        <Button
          type="button"
          :variant="editor.isActive('codeBlock') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="代码块"
          @click="editor.chain().focus().toggleCodeBlock().run()"
        >
          <Code2 class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="分割线">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="分割线"
          @click="editor.chain().focus().setHorizontalRule().run()"
        >
          <Minus class="size-3.5" />
        </Button>
      </SimpleTooltip>

      <Separator
        orientation="vertical"
        class="mx-0.5 h-4"
      />

      <SimpleTooltip content="插入链接">
        <Button
          type="button"
          :variant="editor.isActive('link') ? 'secondary' : 'ghost'"
          size="icon-xs"
          aria-label="插入链接"
          @click="openLinkDialog"
        >
          <Link2 class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip
        v-if="uploadImage"
        content="上传图片"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          :disabled="isUploading"
          aria-label="上传图片"
          @click="triggerImagePicker"
        >
          <Loader2
            v-if="isUploading"
            class="size-3.5 animate-spin"
          />
          <ImagePlus
            v-else
            class="size-3.5"
          />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="清除格式">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="清除格式"
          @click="clearFormatting"
        >
          <Eraser class="size-3.5" />
        </Button>
      </SimpleTooltip>

      <Separator
        orientation="vertical"
        class="mx-0.5 h-4"
      />

      <SimpleTooltip content="撤销">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          :disabled="!editor.can().undo()"
          aria-label="撤销"
          @click="editor.chain().focus().undo().run()"
        >
          <Undo2 class="size-3.5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="重做">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          :disabled="!editor.can().redo()"
          aria-label="重做"
          @click="editor.chain().focus().redo().run()"
        >
          <Redo2 class="size-3.5" />
        </Button>
      </SimpleTooltip>
    </div>

    <div
      class="min-w-0 overflow-y-auto scrollbar-thin"
      :style="{ minHeight, maxHeight }"
    >
      <EditorContent
        v-if="editor"
        :editor="editor"
      />
    </div>

    <div class="flex items-center justify-between gap-2 border-t border-border bg-muted/20 px-3 py-1 text-[11px] text-muted-foreground">
      <span v-if="isUploading">正在上传图片...</span>
      <span v-else-if="uploadImage">支持粘贴或拖拽图片上传</span>
      <span v-else />
      <span
        v-if="maxLength > 0"
        class="tabular-nums"
        :class="{ 'text-destructive font-medium': isNearLimit }"
      >
        {{ charCount }} / {{ maxLength }}
      </span>
    </div>

    <Dialog v-model:open="linkDialogOpen">
      <DialogContent class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>插入链接</DialogTitle>
        </DialogHeader>
        <FormField label="链接地址（留空则清除链接）">
          <Input
            v-model="linkUrl"
            placeholder="https://..."
            @keydown.enter.prevent="confirmLink"
          />
        </FormField>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            @click="linkDialogOpen = false"
          >
            取消
          </Button>
          <Button
            type="button"
            @click="confirmLink"
          >
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>

<style scoped>
:deep(.rich-text-editor-content) {
  padding: 0.75rem 0.875rem;
  font-size: 0.875rem;
  line-height: 1.65;
  color: var(--foreground);
  word-break: break-word;
  min-height: inherit;
}

:deep(.rich-text-editor-content > :first-child) {
  margin-top: 0;
}

:deep(.rich-text-editor-content > :last-child) {
  margin-bottom: 0;
}

:deep(.rich-text-editor-content p) {
  margin: 0.45em 0;
}

:deep(.rich-text-editor-content h1) {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.3;
  margin: 0.75em 0 0.4em;
}

:deep(.rich-text-editor-content h2) {
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.35;
  margin: 0.7em 0 0.35em;
}

:deep(.rich-text-editor-content h3) {
  font-size: 1.0625rem;
  font-weight: 600;
  line-height: 1.4;
  margin: 0.6em 0 0.3em;
}

:deep(.rich-text-editor-content h4) {
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.45;
  margin: 0.55em 0 0.25em;
}

:deep(.rich-text-editor-content ul) {
  list-style: disc;
  padding-left: 1.4em;
  margin: 0.45em 0;
}

:deep(.rich-text-editor-content ol) {
  list-style: decimal;
  padding-left: 1.4em;
  margin: 0.45em 0;
}

:deep(.rich-text-editor-content blockquote) {
  border-left: 3px solid var(--border);
  background: color-mix(in oklch, var(--muted) 45%, transparent);
  color: var(--muted-foreground);
  padding: 0.4em 0.75em;
  margin: 0.6em 0;
  border-radius: 0 var(--radius) var(--radius) 0;
}

:deep(.rich-text-editor-content code) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.85em;
  background: var(--muted);
  padding: 0.15em 0.35em;
  border-radius: 0.25rem;
}

:deep(.rich-text-editor-content pre) {
  background: var(--muted);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.75rem;
  margin: 0.6em 0;
  overflow-x: auto;
  white-space: pre-wrap;
}

:deep(.rich-text-editor-content pre code) {
  background: transparent;
  padding: 0;
}

:deep(.rich-text-editor-content hr) {
  border: none;
  border-top: 1px solid var(--border);
  margin: 0.85em 0;
}

:deep(.rich-text-editor-content a) {
  color: var(--primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

:deep(.rich-text-editor-content img) {
  max-width: 100%;
  height: auto;
  border-radius: var(--radius);
  margin: 0.5em 0;
}

:deep(.rich-text-editor-content p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  color: var(--muted-foreground);
  pointer-events: none;
}
</style>
