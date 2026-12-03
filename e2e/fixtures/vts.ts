import type { Page, WebSocketRoute } from '@playwright/test'

type VtsRequest = { messageType: string; data: Record<string, unknown> }

export async function mockVts(
  page: Page,
  respond: (request: VtsRequest) => unknown,
  onSocket?: (socket: WebSocketRoute) => void,
) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-vts-token', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
  })
  await page.route(/\/api\//, (route) => {
    const self = new URL(route.request().url()).pathname === '/api/account/self'
    return route.fulfill({ json: { code: 200, data: self ? { id: 42, name: '验收主播' } : null } })
  })

  const requests: VtsRequest[] = []
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:8001\/?$/, (socket) => {
    onSocket?.(socket)
    socket.onMessage((raw) => {
      const request = JSON.parse(String(raw)) as VtsRequest
      requests.push(request)
      const { messageType } = request
      const data =
        messageType === 'APIStateRequest'
          ? { active: true, currentSessionAuthenticated: true }
          : (respond(request) ?? {})
      socket.send(
        JSON.stringify({
          ...request,
          messageType: messageType.replace(/Request$/, 'Response'),
          data,
        }),
      )
    })
  })
  return requests
}
