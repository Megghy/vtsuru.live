import type { ZodType } from 'zod'

export interface ApiClientConfig {
  endpoints: readonly string[]
  getAuthToken?: () => string | null
  getImpersonateUser?: () => string | null
}

export interface ApiRequestOptions<TResponse = unknown> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  headers?: Record<string, string>
  body?: unknown
  signal?: AbortSignal
  schema?: ZodType<TResponse>
}

export class ApiHttpError extends Error {
  readonly status: number
  readonly url: string
  readonly body: unknown

  constructor(status: number, url: string, body: unknown) {
    super(`API request failed with status ${status}: ${url}`)
    this.name = 'ApiHttpError'
    this.status = status
    this.url = url
    this.body = body
  }
}

export class ApiClient {
  private readonly endpoints: readonly string[]
  private activeIndex = 0
  private readonly getAuthToken?: () => string | null
  private readonly getImpersonateUser?: () => string | null

  constructor(config: ApiClientConfig) {
    if (config.endpoints.length === 0) {
      throw new Error('ApiClient requires at least one endpoint')
    }
    this.endpoints = config.endpoints
    this.getAuthToken = config.getAuthToken
    this.getImpersonateUser = config.getImpersonateUser
  }

  get baseUrl(): string {
    const endpoint = this.endpoints[this.activeIndex]
    if (!endpoint) {
      throw new Error('Active API endpoint is missing')
    }
    return endpoint
  }

  failover(): string {
    this.activeIndex = (this.activeIndex + 1) % this.endpoints.length
    return this.baseUrl
  }

  async request<TResponse>(
    path: string,
    options: ApiRequestOptions<TResponse> = {},
  ): Promise<TResponse> {
    const url = new URL(path, this.baseUrl)
    const impersonate = this.getImpersonateUser?.()
    if (impersonate) {
      url.searchParams.set('as', impersonate)
    }

    const headers = new Headers(options.headers)
    const token = this.getAuthToken?.()
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`)
    }
    if (options.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }

    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })

    const contentType = response.headers.get('content-type') ?? ''
    const payload = contentType.includes('application/json')
      ? await response.json()
      : await response.text()

    if (!response.ok) {
      throw new ApiHttpError(response.status, url.toString(), payload)
    }

    if (options.schema) {
      return options.schema.parse(payload)
    }

    return payload as TResponse
  }
}
