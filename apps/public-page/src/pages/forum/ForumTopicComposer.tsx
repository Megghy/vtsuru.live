import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { getDefaultApiEndpoints, unwrapOk } from '@vtsuru/api'
import { getApiAccountSelf } from '@vtsuru/api/generated/account'
import { postApiFilesUpload } from '@vtsuru/api/generated/file'
import {
  Button,
  CaptchaWidget,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Spin,
  toast,
} from '@vtsuru/ui'
import { Plus, Send } from 'lucide-react'
import { lazy, Suspense, useId, useState } from 'react'

import { postForumTopic } from '../../api/public-mutations'
import type { PublicForumPage, PublicForumTopic } from '../../api/types'
import { usePublicPage } from '../../context/public-page-context'

const RichTextEditor = lazy(() =>
  import('@vtsuru/ui/rich-text-editor').then(({ RichTextEditor }) => ({ default: RichTextEditor })),
)
const emptyDraft = { title: '', content: '' }
type Draft = typeof emptyDraft

interface ComposerProps {
  ownerId: number
  credentialRevision: number
  isDemo: boolean
  topicsKey: QueryKey
}

function readDraft(key: string | undefined): Draft {
  if (!key) return emptyDraft
  try {
    const draft: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      draft &&
      typeof draft === 'object' &&
      'title' in draft &&
      'content' in draft &&
      typeof draft.title === 'string' &&
      typeof draft.content === 'string'
    ) {
      return { title: draft.title.slice(0, 50), content: draft.content }
    }
  } catch {
    // Storage may be unavailable or contain an older format.
  }
  return emptyDraft
}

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

export function ForumTopicComposer(props: ComposerProps) {
  const [open, setOpen] = useState(false)
  const account = useQuery({
    queryKey: ['public-page', 'forum-draft-account', props.credentialRevision],
    enabled: open && !props.isDemo,
    queryFn: async ({ signal }) => {
      const data = unwrapOk(await getApiAccountSelf({ signal }), '无法获取当前登录账号')
      return data.id
    },
  })
  const accountId = account.data
  const draftKey =
    props.isDemo || accountId === undefined
      ? undefined
      : `vtsuru:forum-topic:${accountId}:${props.ownerId}`
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        发布话题
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>发布新话题</DialogTitle>
            <DialogDescription>请遵守讨论区规则。</DialogDescription>
          </DialogHeader>
          {open &&
            (props.isDemo || account.isSuccess ? (
              <TopicForm
                {...props}
                key={draftKey}
                draftKey={draftKey}
                onClose={() => setOpen(false)}
              />
            ) : account.isError ? (
              <div
                className="space-y-2"
                role="alert"
              >
                <p>{account.error.message}</p>
                <Button
                  variant="outline"
                  onClick={() => void account.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : (
              <Spin label="正在读取账号…" />
            ))}
        </DialogContent>
      </Dialog>
    </>
  )
}

function cacheDemoTopic(
  queryClient: ReturnType<typeof useQueryClient>,
  topicsKey: QueryKey,
  topic: PublicForumTopic,
  revision: number,
) {
  queryClient.setQueryData<PublicForumPage<PublicForumTopic>>(topicsKey, (prev) => ({
    items: [topic, ...(prev?.items ?? [])],
    total: (prev?.total ?? 0) + 1,
    hasMore: false,
  }))
  queryClient.setQueryData(['public-page', 'forum-topic', topic.id, true, revision], topic)
}

interface TopicFormProps extends ComposerProps {
  draftKey: string | undefined
  onClose: () => void
}

function useTopicForm({
  ownerId,
  isDemo,
  credentialRevision,
  topicsKey,
  draftKey,
  onClose,
}: TopicFormProps) {
  const queryClient = useQueryClient()
  const { navigateTo } = usePublicPage()
  const [draft, setDraft] = useState(() => readDraft(draftKey))
  const [storageError, setStorageError] = useState(false)
  const [captcha, setCaptcha] = useState('')
  const [captchaSeed, setCaptchaSeed] = useState(0)

  function updateDraft(next: Draft) {
    setDraft(next)
    if (!draftKey) return
    try {
      if (next.title || next.content) localStorage.setItem(draftKey, JSON.stringify(next))
      else localStorage.removeItem(draftKey)
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }

  const publish = useMutation({
    mutationFn: (value: Draft) =>
      postForumTopic({
        ownerId,
        title: value.title,
        content: value.content,
        isDemo,
        captchaToken: captcha,
      }),
    onSuccess: ({ id }, value) => {
      if (isDemo) {
        const summary = new DOMParser()
          .parseFromString(value.content, 'text/html')
          .body.textContent?.slice(0, 120)
        cacheDemoTopic(
          queryClient,
          topicsKey,
          {
            id,
            title: value.title,
            summary,
            contentHtml: value.content,
            authorName: '演示访客',
            tags: ['讨论'],
            viewCount: 1,
            replyCount: 0,
            likeCount: 0,
            createAt: Date.now(),
            comments: [],
            replies: [],
          },
          credentialRevision,
        )
      } else {
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'forum-topics', ownerId] })
      }
      updateDraft(emptyDraft)
      onClose()
      toast.success('话题已发布')
      if (!isDemo) navigateTo(`forum/topic/${id}`)
    },
    onError: () => {
      setCaptcha('')
      setCaptchaSeed((seed) => seed + 1)
    },
  })
  return { draft, updateDraft, storageError, captcha, setCaptcha, captchaSeed, publish }
}

function TopicForm(props: TopicFormProps) {
  const { draft, updateDraft, storageError, captcha, setCaptcha, captchaSeed, publish } =
    useTopicForm(props)
  const titleId = useId()
  return (
    <>
      <FormField
        label="话题标题"
        htmlFor={titleId}
        required
      >
        <Input
          id={titleId}
          value={draft.title}
          onChange={(event) => updateDraft({ ...draft, title: event.target.value })}
          maxLength={50}
          disabled={publish.isPending}
        />
      </FormField>
      <FormField
        label="正文内容"
        required
      >
        <Suspense fallback={<Spin label="正在加载编辑器…" />}>
          <RichTextEditor
            value={draft.content}
            label="正文内容"
            onChange={(content, isEmpty) =>
              updateDraft({ ...draft, content: isEmpty ? '' : content })
            }
            uploadImage={props.isDemo ? undefined : uploadForumImage}
            onUploadError={(error) =>
              toast.error(error instanceof Error ? error.message : '图片上传失败')
            }
          />
        </Suspense>
      </FormField>
      {storageError && (
        <p
          className="text-xs text-destructive"
          role="status"
        >
          无法保存本地草稿，关闭页面前请复制内容。
        </p>
      )}
      {publish.isError && (
        <p
          className="text-xs text-destructive"
          role="alert"
        >
          {publish.error.message}
        </p>
      )}
      <CaptchaWidget
        token={captcha}
        isDemoFallback={props.isDemo}
        resetSignal={captchaSeed}
        onTokenChange={setCaptcha}
      />
      <DialogFooter>
        <Button
          variant="outline"
          onClick={props.onClose}
          disabled={publish.isPending}
        >
          取消
        </Button>
        <Button
          disabled={!draft.title.trim() || !draft.content || !captcha || publish.isPending}
          onClick={() => publish.mutate({ ...draft, title: draft.title.trim() })}
        >
          <Send />
          {publish.isPending ? '发布中…' : '发布话题'}
        </Button>
      </DialogFooter>
    </>
  )
}
