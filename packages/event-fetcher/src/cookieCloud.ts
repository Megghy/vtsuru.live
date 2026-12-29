export interface CookieCloudCookie {
  name: string
  value: string
  domain?: string
}

export function cookieHeader(cookies: CookieCloudCookie[]) {
  const pairs = new Map<string, { value: string; isRoot: boolean }>()
  for (const cookie of cookies) {
    const name = cookie.name?.trim()
    if (!name || cookie.value == null) continue
    const isRoot = cookie.domain?.toLowerCase() === '.bilibili.com'
    const existing = pairs.get(name)
    if (!existing || isRoot || !existing.isRoot) {
      pairs.set(name, { value: cookie.value, isRoot })
    }
  }
  return Array.from(pairs, ([name, { value }]) => `${name}=${value}`).join('; ')
}

export async function fetchCookieCloud(input: { host: string; key: string; password: string; fetch?: typeof fetch }) {
  const fetchImpl = input.fetch ?? fetch
  const response = await fetchImpl(new URL(`/get/${input.key}`, input.host), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: input.password }),
  })
  if (!response.ok) throw new Error(`无法获取 Cookie: ${response.status}`)
  const json = (await response.json()) as {
    cookie_data?: { 'bilibili.com'?: CookieCloudCookie[] }
  }
  const cookies = json.cookie_data?.['bilibili.com']
  const header = cookies?.length ? cookieHeader(cookies) : ''
  if (!header) throw new Error('已从 CookieCloud 中获取数据, 但其中不存在 BiliBili 的 Cookie')
  return header
}
