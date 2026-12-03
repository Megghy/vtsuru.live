import { useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { unwrapOk } from '@vtsuru/api'
import { getApiFanCardPublicConfig } from '@vtsuru/api/generated/fan-self-profile'
import { lazy, Suspense, useState } from 'react'

import { usePublicPage } from '../context/public-page-context'

const PublicFanCardDialog = lazy(() => import('./PublicFanCardDialog'))

export function useFanCardEntry() {
  const { userInfo, searchParams, isDemoFallback } = usePublicPage()
  const [dialogOpen, setDialogOpen] = useState(false)
  const { history } = useRouter()
  const query = useQuery({
    queryKey: ['public-page', 'fan-card-config', userInfo.id],
    queryFn: async ({ signal }) =>
      unwrapOk(await getApiFanCardPublicConfig({ target: String(userInfo.id) }, { signal })),
    enabled: !isDemoFallback,
    staleTime: 60_000,
  })

  const openFromLink = searchParams['fan-card'] === 1
  function close() {
    setDialogOpen(false)
    if (!openFromLink) return
    const url = new URL(history.location.href, window.location.origin)
    url.searchParams.delete('fan-card')
    history.replace(`${url.pathname}${url.search}${url.hash}`, history.location.state)
  }

  return {
    enabled: query.data?.enableSelfCard === true,
    open: () => setDialogOpen(true),
    dialog:
      dialogOpen || openFromLink ? (
        <Suspense fallback={null}>
          <PublicFanCardDialog
            onClose={close}
            config={query.data}
            configPending={query.isLoading}
          />
        </Suspense>
      ) : null,
  }
}
