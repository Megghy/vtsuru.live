import type { ZodType } from 'zod'

import { getDefaultAuthSession } from './auth'
import { ApiEndpointManager, getDefaultApiEndpoints } from './endpoints'

export interface APIRoot<T = unknown> {
  code: number
  message: string
  data: T
}

export interface PaginationResponse<T = unknown> extends APIRoot<T> {
  total: number
  pn: number
  ps: number
  more: boolean
}

export interface ApiClientConfig {
  endpoints?: ApiEndpointManager | readonly string[]
  getAuthToken?: () => string | null
  getImpersonateUser?: () => string | null
  onUnauthorized?: () => void
}

export interface ApiRequestOptions<TResponse = unknown> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  headers?: Record<string, string>
  params?: Record<string, string | number | boolean | null | undefined>
  body?: unknown
  signal?: AbortSignal
  schema?: ZodType<TResponse>
  retryOnFailover?: boolean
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

export class ApiBusinessError extends Error {
  readonly code: number

  constructor(code: number, message: string) {
    super(message || `API business error (${code})`)
    this.name = 'ApiBusinessError'
    this.code = code
  }
}

export function unwrapOk<T>(resp: APIRoot<T>, fallbackMessage = '请求失败'): T {
  if (resp.code !== 200) {
    throw new ApiBusinessError(resp.code, resp.message || fallbackMessage)
  }
  return resp.data
}

export class ApiClient {
  private readonly manager: ApiEndpointManager | null
  private readonly staticEndpoints: readonly string[] | null
  private staticIndex = 0
  private readonly getAuthToken?: () => string | null
  private readonly getImpersonateUser?: () => string | null
  private readonly onUnauthorized?: () => void

  constructor(config: ApiClientConfig = {}) {
    if (Array.isArray(config.endpoints)) {
      if (config.endpoints.length === 0) {
        throw new Error('ApiClient requires at least one endpoint')
      }
      this.staticEndpoints = config.endpoints
      this.manager = null
    } else {
      this.manager =
        (config.endpoints as ApiEndpointManager | undefined) ?? getDefaultApiEndpoints()
      this.staticEndpoints = null
    }
    this.getAuthToken = config.getAuthToken
    this.getImpersonateUser = config.getImpersonateUser
    this.onUnauthorized = config.onUnauthorized
  }

  get baseUrl(): string {
    if (this.manager) {
      return this.manager.origin
    }
    const endpoint = this.staticEndpoints?.[this.staticIndex]
    if (!endpoint) {
      throw new Error('Active API endpoint is missing')
    }
    return endpoint
  }

  failover(): string {
    if (this.manager) {
      this.manager.markFailover()
      return this.manager.origin
    }
    if (this.staticEndpoints) {
      this.staticIndex = (this.staticIndex + 1) % this.staticEndpoints.length
    }
    return this.baseUrl
  }

  private tryFailover(): boolean {
    if (this.manager) {
      return this.manager.markFailover()
    }
    if (this.staticEndpoints && this.staticIndex + 1 < this.staticEndpoints.length) {
      this.staticIndex += 1
      return true
    }
    return false
  }

  private buildUrl(path: string, params?: ApiRequestOptions['params']): URL {
    const url = /^https?:\/\//i.test(path) ? new URL(path) : new URL(path, this.baseUrl)
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value))
        }
      }
    }
    const impersonate = this.getImpersonateUser?.()
    if (impersonate && !url.searchParams.has('as')) {
      url.searchParams.set('as', impersonate)
    }
    return url
  }

  private prepareBody(body: unknown, headers: Headers): BodyInit | undefined {
    if (body === undefined || body === null) return undefined
    if (
      body instanceof FormData ||
      body instanceof Blob ||
      body instanceof URLSearchParams ||
      typeof body === 'string'
    ) {
      return body
    }
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    return JSON.stringify(body)
  }

  async request<TResponse>(
    path: string,
    options: ApiRequestOptions<TResponse> = {},
  ): Promise<TResponse> {
    const retryOnFailover = options.retryOnFailover ?? true

    const execute = async (): Promise<TResponse> => {
      const url = this.buildUrl(path, options.params)
      const headers = new Headers(options.headers)
      const token = this.getAuthToken?.()
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`)
      }
      const body = this.prepareBody(options.body, headers)

      const response = await fetch(url, {
        method: options.method ?? 'GET',
        headers,
        body,
        signal: options.signal,
      })

      if (response.status === 401) {
        this.onUnauthorized?.()
      }

      const contentType =
        response.headers.get('content-type')?.split(';', 1)[0]?.toLowerCase() ?? ''
      let payload: unknown
      if (contentType === 'application/json' || contentType.endsWith('+json')) {
        payload = await response.json()
      } else if (
        response.ok &&
        (contentType.startsWith('audio/') ||
          contentType.startsWith('image/') ||
          contentType === 'application/octet-stream' ||
          contentType === 'text/calendar')
      ) {
        payload = await response.blob()
      } else {
        payload = await response.text()
      }

      if (!response.ok) {
        throw new ApiHttpError(response.status, url.toString(), payload)
      }

      if (options.schema) {
        return options.schema.parse(payload)
      }

      return payload as TResponse
    }

    try {
      return await execute()
    } catch (error) {
      const isAbort = error instanceof DOMException && error.name === 'AbortError'
      const isHttpError = error instanceof ApiHttpError
      if (retryOnFailover && !isAbort && !isHttpError && this.tryFailover()) {
        return execute()
      }
      throw error
    }
  }
}

let defaultClient: ApiClient | null = null

export function getDefaultApiClient(): ApiClient {
  if (!defaultClient) {
    defaultClient = new ApiClient({
      endpoints: getDefaultApiEndpoints(),
      getAuthToken: () => getDefaultAuthSession().token,
      onUnauthorized: () => getDefaultAuthSession().clear('unauthorized'),
    })
  }
  return defaultClient
}

export function vtsuruMutator<TResponse>(
  url: string,
  options?: RequestInit & Pick<ApiRequestOptions, 'params'>,
): Promise<TResponse> {
  const headers: Record<string, string> = {}
  if (options?.headers) {
    new Headers(options.headers).forEach((value, key) => {
      headers[key] = value
    })
  }
  return getDefaultApiClient().request<TResponse>(url, {
    method: (options?.method as ApiRequestOptions['method']) ?? 'GET',
    headers,
    params: options?.params,
    body: options?.body ?? undefined,
    signal: options?.signal ?? undefined,
  })
}
