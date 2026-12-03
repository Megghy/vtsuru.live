import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthCredentialRevision } from '@vtsuru/api'
import { ForumUserLevels } from '@vtsuru/api/generated'
import { Alert, AlertDescription, Button, Empty, Spin } from '@vtsuru/ui'

import { applyToForum } from '../../api/public-mutations'
import { fetchPublicForumInfo } from '../../api/public-queries'
import type { PublicForumInfo } from '../../api/types'
import { usePublicPage } from '../../context/public-page-context'

export function useForumAccess() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const credentialRevision = useAuthCredentialRevision()
  const queryKey = [
    'public-page',
    'forum-info',
    userInfo.id,
    isDemoFallback,
    credentialRevision,
  ] as const
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchPublicForumInfo(userInfo.id, isDemoFallback, signal),
  })
  const info = query.data
  const canView = Boolean(
    info &&
    info.level >= info.allowedViewerLevel &&
    (!info.requireApply || info.level >= ForumUserLevels.Member),
  )
  const canPost = Boolean(
    canView &&
    info &&
    (isDemoFallback ||
      (info.level > ForumUserLevels.Guest &&
        info.allowPost &&
        info.level >= info.allowedPostLevel)),
  )
  const canInteract = isDemoFallback || Boolean(info && info.level > ForumUserLevels.Guest)
  return { query, queryKey, info, canView, canPost, canInteract, credentialRevision }
}

export function ForumAccessNotice({ access }: { access: ReturnType<typeof useForumAccess> }) {
  const { isDemoFallback } = usePublicPage()
  const queryClient = useQueryClient()
  const { query, info, queryKey } = access
  const apply = useMutation({
    mutationFn: (forum: PublicForumInfo) => applyToForum(forum.ownerId, isDemoFallback),
    onSuccess: async (_, forum) => {
      queryClient.setQueryData(queryKey, { ...forum, isApplied: true })
      await queryClient.invalidateQueries({ queryKey, exact: true })
    },
  })

  if (query.isPending) return <Spin label="加载讨论区…" />
  if (query.isError)
    return (
      <Empty
        title="无法获取讨论区信息"
        action={
          <Button
            variant="outline"
            onClick={() => void query.refetch()}
          >
            重试
          </Button>
        }
      />
    )
  if (!info) return <Empty title="该用户尚未创建讨论区" />

  return (
    <Alert>
      <AlertDescription className="space-y-2">
        <p>当前账号无法查看「{info.name}」的内容。</p>
        {info.level === ForumUserLevels.Guest ? (
          <p>
            请先在
            <a
              href="/manage"
              target="_blank"
              rel="noopener noreferrer"
              className="mx-1 text-primary underline"
            >
              工作台登录站内账号
            </a>
            ，再返回此页。
          </p>
        ) : info.level >= ForumUserLevels.Member ? (
          <p>当前成员等级未达到讨论区的查看要求。</p>
        ) : info.isApplied ? (
          <p>申请已提交，正在等待管理员审核。</p>
        ) : (
          <Button
            disabled={apply.isPending}
            onClick={() => apply.mutate(info)}
          >
            申请加入讨论区
          </Button>
        )}
        {apply.isError && <p className="text-destructive">{apply.error.message}</p>}
        <Button
          variant="outline"
          disabled={query.isFetching || apply.isPending}
          onClick={() => void query.refetch()}
        >
          刷新访问状态
        </Button>
      </AlertDescription>
    </Alert>
  )
}
