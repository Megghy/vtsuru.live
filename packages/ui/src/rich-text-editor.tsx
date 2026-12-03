import { Image } from '@tiptap/extension-image'
import { Link } from '@tiptap/extension-link'
import { EditorContent, useEditor } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'

import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Separator,
  SimpleTooltip,
} from './index'

interface RichTextEditorProps {
  value: string
  onChange: (html: string, isEmpty: boolean) => void
  label?: string
  uploadImage?: (file: File) => Promise<{ src: string; alt: string }>
  onUploadingChange?: (uploading: boolean) => void
  onUploadError?: (error: unknown) => void
}

export function RichTextEditor({
  value,
  onChange,
  label,
  uploadImage,
  onUploadingChange,
  onUploadError,
}: RichTextEditorProps) {
  const imageInput = useRef<HTMLInputElement>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [linkDialogOpen, setLinkDialogOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [imageDialogOpen, setImageDialogOpen] = useState(false)
  const [imageUrl, setImageUrl] = useState('')

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: false,
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
      Image.configure({
        inline: false,
      }),
    ],
    content: value,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label ?? '富文本正文',
        class:
          'min-h-40 max-h-72 overflow-y-auto scrollbar-thin px-3 py-2.5 text-xs leading-relaxed outline-none prose prose-sm dark:prose-invert max-w-none',
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML(), ed.isEmpty)
    },
  })

  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    if (editor.getHTML() !== value) {
      editor.commands.setContent(value, { emitUpdate: false })
    }
  }, [editor, value])

  if (!editor || !editor.schema) {
    return (
      <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
        正在初始化富文本编辑器...
      </div>
    )
  }

  async function handleImageFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !uploadImage || !editor) return
    setUploadingImage(true)
    onUploadingChange?.(true)
    try {
      const image = await uploadImage(file)
      if (!editor.isDestroyed) editor.chain().focus().setImage(image).run()
    } catch (error) {
      onUploadError?.(error)
    } finally {
      setUploadingImage(false)
      if (!editor.isDestroyed) onUploadingChange?.(false)
    }
  }

  return (
    <div className="overflow-hidden rounded-lg border border-input bg-background [&_.tiptap_img]:max-w-full [&_.tiptap_pre]:whitespace-pre-wrap [&_.tiptap]:wrap-anywhere">
      {uploadImage && (
        <input
          ref={imageInput}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-label="图片文件"
          onChange={(event) => void handleImageFile(event)}
        />
      )}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/40 p-1">
        <SimpleTooltip content="加粗">
          <Button
            variant={editor.isActive('bold') ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleBold().run()}
            aria-label="加粗"
          >
            <Bold className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="斜体">
          <Button
            variant={editor.isActive('italic') ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            aria-label="斜体"
          >
            <Italic className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="删除线">
          <Button
            variant={editor.isActive('strike') ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            aria-label="删除线"
          >
            <Strikethrough className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="行内代码">
          <Button
            variant={editor.isActive('code') ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleCode().run()}
            aria-label="行内代码"
          >
            <Code className="size-3.5" />
          </Button>
        </SimpleTooltip>

        <Separator
          orientation="vertical"
          className="h-4 mx-0.5"
        />

        <SimpleTooltip content="二级标题">
          <Button
            variant={editor.isActive('heading', { level: 2 }) ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            aria-label="二级标题"
          >
            <Heading2 className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="三级标题">
          <Button
            variant={editor.isActive('heading', { level: 3 }) ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            aria-label="三级标题"
          >
            <Heading3 className="size-3.5" />
          </Button>
        </SimpleTooltip>

        <Separator
          orientation="vertical"
          className="h-4 mx-0.5"
        />

        <SimpleTooltip content="无序列表">
          <Button
            variant={editor.isActive('bulletList') ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            aria-label="无序列表"
          >
            <List className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="有序列表">
          <Button
            variant={editor.isActive('orderedList') ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            aria-label="有序列表"
          >
            <ListOrdered className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="引用块">
          <Button
            variant={editor.isActive('blockquote') ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            aria-label="引用块"
          >
            <Quote className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="分割线">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            aria-label="分割线"
          >
            <Minus className="size-3.5" />
          </Button>
        </SimpleTooltip>

        <Separator
          orientation="vertical"
          className="h-4 mx-0.5"
        />

        <SimpleTooltip content="插入链接">
          <Button
            variant={editor.isActive('link') ? 'secondary' : 'ghost'}
            size="icon-xs"
            onClick={() => {
              const prev = editor.getAttributes('link').href
              setLinkUrl(typeof prev === 'string' ? prev : '')
              setLinkDialogOpen(true)
            }}
            aria-label="插入链接"
          >
            <Link2 className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content={uploadImage ? '上传图片' : '插入图片'}>
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={uploadingImage}
            onClick={() => {
              if (uploadImage) {
                imageInput.current?.click()
                return
              }
              setImageUrl('')
              setImageDialogOpen(true)
            }}
            aria-label={uploadImage ? '上传图片' : '插入图片'}
          >
            <ImageIcon className="size-3.5" />
          </Button>
        </SimpleTooltip>

        <Separator
          orientation="vertical"
          className="h-4 mx-0.5"
        />

        <SimpleTooltip content="撤销">
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={!editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
            aria-label="撤销"
          >
            <Undo2 className="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="重做">
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={!editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
            aria-label="重做"
          >
            <Redo2 className="size-3.5" />
          </Button>
        </SimpleTooltip>
      </div>

      <EditorContent editor={editor} />

      <Dialog
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>插入超链接</DialogTitle>
          </DialogHeader>
          <FormField label="链接地址（留空清除链接）">
            <Input
              value={linkUrl}
              placeholder="https://..."
              onChange={(e) => setLinkUrl(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setLinkDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={() => {
                const trimmed = linkUrl.trim()
                if (!trimmed) {
                  editor.chain().focus().extendMarkRange('link').unsetLink().run()
                } else {
                  editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run()
                }
                setLinkDialogOpen(false)
              }}
            >
              确定
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={imageDialogOpen}
        onOpenChange={setImageDialogOpen}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>插入图片</DialogTitle>
          </DialogHeader>
          <FormField label="图片 URL">
            <Input
              value={imageUrl}
              placeholder="https://..."
              onChange={(e) => setImageUrl(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setImageDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={!imageUrl.trim()}
              onClick={() => {
                editor.chain().focus().setImage({ src: imageUrl.trim() }).run()
                setImageDialogOpen(false)
              }}
            >
              插入
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
