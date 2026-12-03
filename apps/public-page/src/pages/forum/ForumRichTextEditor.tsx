import { getDefaultApiEndpoints, unwrapOk } from '@vtsuru/api'
import { postApiFilesUpload } from '@vtsuru/api/generated/file'
import { Spin, toast } from '@vtsuru/ui'
import { lazy, Suspense } from 'react'

const RichTextEditor = lazy(() =>
  import('@vtsuru/ui/rich-text-editor').then(({ RichTextEditor }) => ({ default: RichTextEditor })),
)

async function uploadForumImage(file: File): Promise<{ src: string; alt: string }> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
  if (file.size > 10 * 1024 * 1024) throw new Error('图片不能超过 10 MB')
  const [uploaded] =
    unwrapOk(await postApiFilesUpload({ files: [file], store: 'forum' }), '图片上传失败') ?? []
  if (!uploaded?.path) throw new Error('上传结果缺少图片地址')
  return {
    src: getDefaultApiEndpoints().resolveFileUrl(uploaded.path),
    alt: uploaded.name ?? file.name,
  }
}

interface ForumRichTextEditorProps {
  isDemo: boolean
  label: string
  value: string
  onChange: (value: string) => void
  onUploadingChange: (uploading: boolean) => void
}

export function ForumRichTextEditor({
  isDemo,
  label,
  value,
  onChange,
  onUploadingChange,
}: ForumRichTextEditorProps) {
  return (
    <Suspense fallback={<Spin label="正在加载编辑器…" />}>
      <RichTextEditor
        value={value}
        label={label}
        onChange={(html, isEmpty) => onChange(isEmpty ? '' : html)}
        uploadImage={isDemo ? undefined : uploadForumImage}
        onUploadingChange={onUploadingChange}
        onUploadError={(error) =>
          toast.error(error instanceof Error ? error.message : '图片上传失败')
        }
      />
    </Suspense>
  )
}
