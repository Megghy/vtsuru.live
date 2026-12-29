import type { APIRoot, PaginationResponse } from '@/api/client-types'
import {
  getAPIUrl,
  isManagedAPIUrl,
  mapToCurrentAPI,
  markAPIFailover,
  selectedAPIKey,
  resolveFileUrl,
} from '@/shared/config'

import { getActiveAuthToken } from './auth'
import { isObsRoutePath } from '@/shared/utils/network'

export const DEMO_READ_ONLY_HEADER = 'X-VTsuru-Demo-ReadOnly'

type DemoReadOnlyHandler = (message: string) => void
let demoReadOnlyHandler: DemoReadOnlyHandler | null = null

const DEFAULT_DEMO_READ_ONLY_MESSAGE = '当前为体验模式，注册后可保存修改'
const demoReadOnlyResponses = new WeakSet<object>()

export class DemoReadOnlyError extends Error {
  constructor(message = DEFAULT_DEMO_READ_ONLY_MESSAGE) {
    super(message || DEFAULT_DEMO_READ_ONLY_MESSAGE)
    this.name = 'DemoReadOnlyError'
  }
}

export function isDemoReadOnlyError(error: unknown): error is DemoReadOnlyError {
  return error instanceof DemoReadOnlyError
}

export function isDemoReadOnlyResponse(resp: unknown): boolean {
  return Boolean(resp && typeof resp === 'object' && demoReadOnlyResponses.has(resp))
}

export function registerDemoReadOnlyHandler(handler: DemoReadOnlyHandler | null) {
  demoReadOnlyHandler = handler
}

export function unwrapOk<T>(resp: { code: number; message?: string; data: T }, failMessage: string): T {
  if (resp.code !== 200) {
    if (isDemoReadOnlyResponse(resp)) {
      throw new DemoReadOnlyError(resp.message || DEFAULT_DEMO_READ_ONLY_MESSAGE)
    }
    throw new Error(resp.message || failMessage)
  }
  return resp.data
}

export type QueryRequestOptions = {
  signal?: AbortSignal
  timeoutMs?: number
  retryOnFailover?: boolean
}

export class QueryRequestError extends Error {
  requestUrl?: string
  constructor(
    public kind: 'timeout' | 'aborted' | 'network',
    message: string,
    public cause?: unknown,
  ) {
    super(message)
    this.name = 'QueryRequestError'
  }
}

function createRequestSignal(signal?: AbortSignal, timeoutMs?: number) {
  const controller = new AbortController()
  let didTimeout = false
  let timeoutId: number | undefined

  const abortFromParent = () => {
    controller.abort()
  }

  if (signal) {
    if (signal.aborted) {
      abortFromParent()
    } else {
      signal.addEventListener('abort', abortFromParent, { once: true })
    }
  }

  if (timeoutMs && timeoutMs > 0) {
    timeoutId = window.setTimeout(() => {
      didTimeout = true
      controller.abort()
    }, timeoutMs)
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId)
      }
      signal?.removeEventListener('abort', abortFromParent)
    },
    didTimeout: () => didTimeout,
  }
}

function toQueryRequestError(error: unknown, didTimeout: boolean) {
  if (error instanceof QueryRequestError) return error
  if (didTimeout) return new QueryRequestError('timeout', '请求超时', error)
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new QueryRequestError('aborted', '请求已取消', error)
  }
  return new QueryRequestError('network', '网络请求失败', error)
}

async function readResponseJson<T>(response: Response): Promise<T> {
  const isDemoBlocked = response.headers.get(DEMO_READ_ONLY_HEADER) === '1'
  const fallbackDemoMsg = DEFAULT_DEMO_READ_ONLY_MESSAGE
  const text = await response.text()
  if (text) {
    try {
      const parsed = JSON.parse(text, (_key, value) => (typeof value === 'string' ? resolveFileUrl(value) : value)) as T
      const hasDemoFlag =
        isDemoBlocked ||
        Boolean(
          parsed &&
            typeof parsed === 'object' &&
            'data' in parsed &&
            (parsed as { data?: { demoReadOnly?: unknown } }).data?.demoReadOnly === true,
        )
      if (hasDemoFlag) {
        if (parsed && typeof parsed === 'object') {
          demoReadOnlyResponses.add(parsed)
        }
        const msg =
          parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as { message?: unknown }).message === 'string'
            ? (parsed as { message: string }).message
            : fallbackDemoMsg
        demoReadOnlyHandler?.(msg)
      }
      return parsed
    } catch (error) {
      if (isDemoBlocked) {
        demoReadOnlyHandler?.(fallbackDemoMsg)
      }
      if (response.status >= 500) throw error
      throw new QueryRequestError('network', `请求失败 (${response.status})`, error)
    }
  }
  if (isDemoBlocked) {
    demoReadOnlyHandler?.(fallbackDemoMsg)
  }
  if (response.status >= 500) {
    throw new TypeError(`Empty ${response.status} response`)
  }
  throw new QueryRequestError('network', `请求失败 (${response.status})`)
}

function shouldRetryOnFailover(error: QueryRequestError, retryOnFailover: boolean) {
  if (!retryOnFailover || error.kind === 'aborted') return false
  if (selectedAPIKey.value !== 'main') return false
  const requestUrl = error.requestUrl
  if (!requestUrl || !isManagedAPIUrl(requestUrl)) return false
  return !requestUrl.startsWith(getAPIUrl('failover'))
}

function isTrustedAuthTargetUrl(targetUrl?: string): boolean {
  if (!targetUrl) return true
  if (targetUrl.startsWith('/') && !targetUrl.startsWith('//')) return true
  return isManagedAPIUrl(targetUrl)
}

function buildAuthHeaders(headers?: [string, string][], targetUrl?: string) {
  const h: Record<string, string> = {}
  let hasAuthorization = false
  ;(headers ?? []).forEach((header) => {
    h[header[0]] = header[1]
    if (header[0].toLowerCase() === 'authorization') {
      hasAuthorization = true
    }
  })
  const activeToken = getActiveAuthToken()
  if (!hasAuthorization && activeToken && isTrustedAuthTargetUrl(targetUrl)) {
    h.Authorization = `Bearer ${activeToken}`
  }
  return h
}

export type QueryParams = Record<string, string | number | boolean | null | undefined> | URLSearchParams

function serializeBody(body: unknown) {
  if (body instanceof FormData) return body
  if (typeof body === 'string') return body
  return JSON.stringify(body)
}

export async function QueryPostAPI<T>(
  urlString: string,
  body?: unknown,
  headers?: [string, string][],
  contentType?: string,
  options?: QueryRequestOptions,
): Promise<APIRoot<T>> {
  return QueryPostAPIWithParams<T>(urlString, undefined, body, contentType, headers, options)
}

export async function QueryPatchAPI<T>(
  urlString: string,
  body?: unknown,
  headers?: [string, string][],
  options?: QueryRequestOptions,
): Promise<APIRoot<T>> {
  let url: URL
  try {
    url = new URL(urlString.toString())
  } catch {
    throw new Error('请求地址无效')
  }
  return QueryAPIInternal<APIRoot<T>>(
    url,
    {
      method: 'patch',
      headers: {
        ...buildAuthHeaders(headers, url.toString()),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    options,
  )
}

export async function QueryPostAPIWithParams<T>(
  urlString: string,
  params?: QueryParams,
  body?: unknown,
  contentType: string = 'application/json',
  headers?: [string, string][],
  options?: QueryRequestOptions,
): Promise<APIRoot<T>> {
  return QueryPostAPIWithParamsInternal<APIRoot<T>>(urlString, params, body, contentType, headers, options)
}

async function QueryPostAPIWithParamsInternal<T>(
  urlString: string,
  params: QueryParams | undefined,
  body: unknown,
  contentType: string,
  headers: [string, string][] = [],
  options?: QueryRequestOptions,
): Promise<T> {
  let url: URL
  try {
    url = new URL(urlString.toString())
  } catch {
    throw new Error('请求地址无效')
  }
  url.search = getParams(params, url.toString())
  const h = buildAuthHeaders(headers, url.toString())

  // 当使用FormData时，不手动设置Content-Type，让浏览器自动添加boundary
  if (!(body instanceof FormData)) {
    h['Content-Type'] = contentType
  }

  return QueryAPIInternal<T>(
    url,
    {
      method: 'post',
      headers: h,
      body: serializeBody(body),
    },
    options,
  )
}
const DEFAULT_REQUEST_TIMEOUT_MS = 20_000

async function QueryAPIInternal<T>(url: URL, init: RequestInit, options?: QueryRequestOptions) {
  const rawUrl = url.toString()
  // 普通请求默认设置超时，避免网络黑洞下 fetch 永久 pending 导致启动或页面加载卡死；FormData 上传不强制短超时
  const effectiveTimeoutMs =
    options?.timeoutMs !== undefined
      ? options.timeoutMs
      : init.body instanceof FormData
        ? undefined
        : DEFAULT_REQUEST_TIMEOUT_MS
  const request = async () => {
    const mappedUrl = mapToCurrentAPI(rawUrl)
    const { signal, cleanup, didTimeout } = createRequestSignal(options?.signal, effectiveTimeoutMs)
    try {
      const data = await fetch(mappedUrl, { ...init, signal })
      return await readResponseJson<T>(data)
    } catch (error) {
      const queryError = toQueryRequestError(error, didTimeout())
      if (!(error instanceof QueryRequestError)) {
        queryError.requestUrl = mappedUrl
      }
      throw queryError
    } finally {
      cleanup()
    }
  }

  try {
    return await request()
  } catch (e) {
    const queryError = toQueryRequestError(e, false)
    if (shouldRetryOnFailover(queryError, options?.retryOnFailover ?? true)) {
      markAPIFailover()
      console.log('默认API异常, 切换至故障转移节点')
      return request()
    }
    console.error(`[${init.method}] API调用失败: ${e}`)
    throw queryError
  }
}
export async function QueryGetAPI<T>(
  urlString: string,
  params?: QueryParams,
  headers?: [string, string][],
  options?: QueryRequestOptions,
): Promise<APIRoot<T>> {
  return QueryGetAPIInternal<APIRoot<T>>(urlString, params, headers, options)
}

export async function QueryDeleteAPI<T>(
  urlString: string,
  params?: QueryParams,
  headers?: [string, string][],
  options?: QueryRequestOptions,
): Promise<APIRoot<T>> {
  const url = new URL(urlString)
  url.search = getParams(params, url.toString())
  return QueryAPIInternal<APIRoot<T>>(
    url,
    {
      method: 'delete',
      headers: buildAuthHeaders(headers, url.toString()),
    },
    options,
  )
}

async function QueryGetAPIInternal<T>(
  urlString: string,
  params?: QueryParams,
  headers?: [string, string][],
  options?: QueryRequestOptions,
) {
  try {
    let url: URL
    try {
      url = new URL(urlString.toString())
    } catch {
      throw new Error('请求地址无效')
    }
    url.search = getParams(params, url.toString())
    const h = buildAuthHeaders(headers, url.toString())
    return await QueryAPIInternal<T>(url, { method: 'get', headers: h }, options)
  } catch (err) {
    console.log(`url:${urlString}, error:${err}`)
    throw err
  }
}
function getParams(params?: QueryParams, targetUrl?: string) {
  const urlParams = new URLSearchParams(window.location.search)

  // 避免修改调用方传入的 params，并过滤掉 undefined（URLSearchParams 会把它序列化成字符串 "undefined"）
  const resultParams = (() => {
    if (!params) return new URLSearchParams()
    if (params instanceof URLSearchParams) return new URLSearchParams(params.toString())

    const cleanedParams: Record<string, any> = {}
    Object.keys(params).forEach((k) => {
      if (params[k] !== undefined) cleanedParams[k] = params[k]
    })
    return new URLSearchParams(cleanedParams)
  })()

  // 仅向受管 API 源站透传敏感查询参数，防止第三方请求泄漏 `as` 或 `token`
  if (!isTrustedAuthTargetUrl(targetUrl)) {
    return resultParams.toString()
  }

  // 全站透传 `as`（管理员模拟登录用），不覆盖调用方显式传入的参数
  if (urlParams.has('as') && !resultParams.has('as')) {
    resultParams.set('as', urlParams.get('as') || '')
  }

  // `token` 更敏感：仅在特定页面透传，避免普通页面意外把 token 带到所有请求中
  const pathname = window.location.pathname
  const allowTokenPassthrough = isObsRoutePath(pathname) || pathname === '/join'
  if (allowTokenPassthrough && urlParams.has('token') && !resultParams.has('token')) {
    resultParams.set('token', urlParams.get('token') || '')
  }

  return resultParams.toString()
}
export async function QueryPostPaginationAPI<T>(url: string, body?: unknown): Promise<PaginationResponse<T>> {
  return QueryPostAPIWithParamsInternal<PaginationResponse<T>>(url, undefined, body, 'application/json')
}
export async function QueryGetPaginationAPI<T>(
  urlString: string,
  params?: QueryParams,
): Promise<PaginationResponse<T>> {
  return QueryGetAPIInternal<PaginationResponse<T>>(urlString, params)
}
export function GetHeaders(): [string, string][] {
  const activeToken = getActiveAuthToken()
  if (!activeToken) return []
  return [['Authorization', `Bearer ${activeToken}`]]
}
