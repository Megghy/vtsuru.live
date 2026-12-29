import { QueryRequestError } from '@/api/query'

const TECHNICAL_ERROR_PATTERN =
  /\b(?:TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|DOMException|AbortError|NetworkError|AxiosError|FetchError|SecurityError|NotAllowedError|NotFoundError|InvalidStateError|Failed to fetch|Load failed|Network request failed|Unexpected token|Unexpected end of JSON|is not a function|Cannot read propert(?:y|ies)|Cannot destructure|undefined is not|null is not|ERR_[A-Z0-9_]+|net::ERR_[A-Z0-9_]+|ECONN[A-Z]+|ETIMEDOUT|ENOTFOUND|ENOENT|EACCES|EPERM|EADDRINUSE|EPIPE|EHOSTUNREACH|ENETUNREACH|Empty \d{3} response|HTTP\s*\d{3}|status(?:\s+code)?[:\s]+\d{3}|timeout of \d+\w*|os error \d+|serde_json|reqwest::|tauri::|anyhow::|panicked at|System\.[A-Za-z0-9_.]+Exception|SqlException|StackExchange\.Redis|SQLSTATE|Npgsql|PostgreSQL|close code \d+|WebSocket\s+(?:closed|error|failed|is already|connection)|Bad Request|Unauthorized|Forbidden|Not Found|Bad Gateway|Service Unavailable|Gateway Timeout|Internal Server Error|Payload Too Large|Too Many Requests|Method Not Allowed|Unprocessable Entity|socket hang up|connection refused|connection reset|broken pipe|timed out|EOF while|\d+\s*bytes)\b|\b[A-Za-z0-9_]+(?:Exception|Error)\s*:|[（(](?:code[:：\s]*)?-?\d{3,}[)）]|无效的\s*API\s*地址|^\[object\s+\w+\]$|"\w+"\s*:|^\s*at\s+\S+\s*\(|<!doctype\s+html|<html\b/im

// 拦截中文前缀后拼接的底层英文异常短句（如 "保存失败: failed to decode response"），不误伤全大写或专有名词（如 "OBS WebSocket API"）
const EMBEDDED_ENGLISH_SENTENCE_PATTERN = /\b(?:[A-Z][a-z]+|[a-z]{2,})\s+[a-z]{2,}\s+[a-z]{2,}\b/

const HTTP_STATUS_MESSAGE_PATTERN = /^(?:请求失败|(?:请求|保存|加载|操作|上传)[^:：()（）]{0,18}|[^:：()（）]{1,20})\s*\(([45]\d{2})\)$/
const CJK_CHAR_PATTERN = /[\u4e00-\u9fff]/

function mapHttpStatusToMessage(status: number, fallback: string): string {
  if (status === 401) return '登录状态已失效，请重新登录'
  if (status === 403) return '暂无操作权限'
  if (status === 404) return '请求的内容不存在'
  if (status === 408) return '请求超时，请稍后重试'
  if (status === 413) return '上传文件过大，请压缩后重试'
  if (status === 429) return '操作过于频繁，请稍后重试'
  if (status >= 500) return '服务暂时不可用，请稍后重试'
  return fallback
}

export function isSafeUserErrorMessage(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 160 || trimmed.includes('\n')) return false
  if (TECHNICAL_ERROR_PATTERN.test(trimmed)) return false
  if (EMBEDDED_ENGLISH_SENTENCE_PATTERN.test(trimmed)) return false
  return CJK_CHAR_PATTERN.test(trimmed)
}

/**
 * 将未知异常映射为面向用户的可读中文提示，过滤底层运行时异常、英文报错、HTTP 状态码与堆栈信息。
 */
export function getUserErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof QueryRequestError) {
    if (error.kind === 'timeout') return '请求超时，请稍后重试'
    if (error.kind === 'aborted') return '请求已取消'
    const statusMatch = HTTP_STATUS_MESSAGE_PATTERN.exec(error.message.trim())
    if (statusMatch) {
      return mapHttpStatusToMessage(Number(statusMatch[1]), fallback)
    }
    return '网络请求失败，请检查网络后重试'
  }

  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string'
          ? (error as { message: string }).message
          : ''

  const trimmed = raw.trim()
  if (!trimmed) return fallback

  const statusMatch = HTTP_STATUS_MESSAGE_PATTERN.exec(trimmed)
  if (statusMatch) {
    return mapHttpStatusToMessage(Number(statusMatch[1]), fallback)
  }

  if (isSafeUserErrorMessage(trimmed)) return trimmed
  return fallback
}

/**
 * 将操作前缀与映射后的用户可读原因拼接，自动避免重复前缀与底层错误泄露。
 */
export function formatUserError(prefix: string, error: unknown): string {
  const cleanPrefix = prefix.trim().replace(/[:：]+$/, '')
  const detail = getUserErrorMessage(error, '')
  if (!detail || detail === cleanPrefix) {
    return cleanPrefix
  }
  if (detail.startsWith(`${cleanPrefix}：`) || detail.startsWith(`${cleanPrefix}:`)) {
    return detail.replace(/^([^:：]+):/, '$1：')
  }
  return `${cleanPrefix}：${detail}`
}
