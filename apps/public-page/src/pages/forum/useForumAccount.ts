import { useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import { getApiAccountSelf } from '@vtsuru/api/generated/account'

export function useForumAccount(credentialRevision: number, enabled: boolean) {
  return useQuery({
    queryKey: ['public-page', 'forum-account', credentialRevision],
    enabled,
    queryFn: async ({ signal }) => {
      const account = unwrapOk(await getApiAccountSelf({ signal }), '无法获取当前登录账号')
      return account.id
    },
  })
}
