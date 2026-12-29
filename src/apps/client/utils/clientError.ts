import { QueryRequestError } from '@/api/query'
import { getUserErrorMessage, isSafeUserErrorMessage } from '@/shared/utils/userError'

export type ClientErrorDomain = 'generic' | 'obs' | 'vts' | 'bili' | 'audio' | 'transcription' | 'shortcut' | 'file'

const CLIENT_TECHNICAL_NOISE_RE =
  /\b(?:os error \d+|errno\s*-?\d+|EADDRINUSE|ECONNREFUSED|ECONNRESET|EPIPE|EACCES|EPERM|ENOENT|ETIMEDOUT|ENOTFOUND|ERR_[A-Z0-9_]+|WebSocket|close\s*code\s*\d+|status\s*code\s*\d+|status:\s*\d{3}|HTTP\s*\d{3}|__TAURI_INTERNALS__|tauri::|std::io|reqwest::|tokio::|anyhow::|serde_json|panicked at|System\.\w*Exception|Npgsql|SqlException|StackExchange\.Redis|SyntaxError|TypeError|RangeError|DOMException|OBSWebSocketError|VTubeStudioError|Invalid regular expression)\b|[（(]\s*(?:code|errcode|status|error_?id)\s*[:：=]?\s*-?\d{2,}\s*[)）]|^\s*at\s+\S+\s*\(/i

const TRAILING_CODE_SUFFIX_RE = /\s*[（(]\s*(?:code|errcode|status|error_?id)\s*[:：=]?\s*-?\d+\s*[)）]\s*$/i
const TRAILING_HTTP_SUFFIX_RE = /\s*[:：-]?\s*HTTP\s*\d{3}(?:\s+[\w\s-]+)?$/i

function extractRawErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error.trim()
  if (error instanceof Error) return error.message.trim()
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>
    if (typeof record.message === 'string' && record.message.trim()) return record.message.trim()
    if (typeof record.msg === 'string' && record.msg.trim()) return record.msg.trim()
    if (typeof record.error === 'string' && record.error.trim()) return record.error.trim()
  }
  return ''
}

function extractErrorCode(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined
  const record = error as Record<string, unknown>
  if (typeof record.code === 'number') return record.code
  const data = record.data as Record<string, unknown> | undefined
  if (data && typeof data.errorID === 'number') return data.errorID
  if (typeof record.errorID === 'number') return record.errorID
  return undefined
}

function mapDomainSpecificError(raw: string, code: number | undefined, domain: ClientErrorDomain): string | null {
  if (domain === 'obs') {
    if (code === 4009 || /authentication failed|invalid.*password|auth.*fail/i.test(raw)) {
      return 'OBS 连接密码不正确，请核对后重试'
    }
    if (code === 4006 || /unsupported.*rpc|rpc\s*version|version.*not supported/i.test(raw)) {
      return '当前 OBS 版本不兼容，请升级至 OBS Studio 28 或更高版本'
    }
    if (/output is already active|already streaming/i.test(raw)) {
      return 'OBS 当前已在推流中'
    }
    if (/output is not active|not streaming/i.test(raw)) {
      return 'OBS 当前未在推流'
    }
    if (/no source was found|no scene was found|resource not found|cannot find.*scene|cannot find.*input/i.test(raw)) {
      return '未在 OBS 中找到目标场景或来源，请刷新列表后重试'
    }
    if (/not connected|not identified|socket is not open|connection.*closed|close\s*code\s*1006/i.test(raw)) {
      return 'OBS 连接已断开，请确认 OBS 已启动并重新连接'
    }
    if (/econnrefused|connection refused|failed to connect|unable to connect|websocket/i.test(raw)) {
      return '无法连接到 OBS，请确认 OBS 已启动并开启 WebSocket 服务'
    }
  }

  if (domain === 'vts') {
    if (code === 50 || /user rejected|rejected.*auth|authentication.*rejected/i.test(raw)) {
      return 'VTube Studio 拒绝了插件授权，请重新连接并在 VTube Studio 弹窗中点击允许'
    }
    if (code === 51 || /token.*invalid|authentication.*failed|not authenticated/i.test(raw)) {
      return 'VTube Studio 授权已失效，请点击重新授权'
    }
    if (/api.*not enabled|plugin api.*disabled|not enabled/i.test(raw)) {
      return 'VTube Studio 未开启插件 API，请先在设置中打开「启动 API」'
    }
    if (/no model.*loaded|model not loaded/i.test(raw)) {
      return 'VTube Studio 当前未加载模型'
    }
    if (/hotkey.*not found|invalid hotkey/i.test(raw)) {
      return '未找到对应的 VTube Studio 热键，请刷新热键列表'
    }
    if (/expression.*not found|invalid expression/i.test(raw)) {
      return '未找到对应的表情文件，请刷新表情列表'
    }
    if (/post[\s-]?processing.*not supported|post[\s-]?processing.*disabled/i.test(raw)) {
      return '当前 VTube Studio 未启用或不支持画面滤镜功能'
    }
    if (/cooldown|too fast|rate limit/i.test(raw)) {
      return 'VTube Studio 操作过于频繁，请稍后重试'
    }
    if (/econnrefused|connection refused|failed to connect|socket.*closed|close\s*code|websocket/i.test(raw)) {
      return '无法连接到 VTube Studio，请确认软件已启动并开启插件 API'
    }
  }

  if (domain === 'bili') {
    if (code === -101 || /未登录|账号未登录|cookie.*失效|sessdata/i.test(raw)) {
      return 'B站登录状态已失效，请前往账号管理重新扫码登录'
    }
    if (code === -111 || /csrf|bili_jct/i.test(raw)) {
      return 'B站登录凭据不完整或已过期，请重新扫码登录'
    }
    if (code === -412 || code === -352 || /风控|请求被拦截|访问权限不足/.test(raw)) {
      return '触发了 B站安全限制，请稍后重试或重新登录账号'
    }
    if (code === -403 || /无权限|权限不足/.test(raw)) {
      return '当前 B站账号无此操作权限'
    }
    if (/wbi/i.test(raw)) {
      return 'B站接口校验失败，请稍后重试或重新登录账号'
    }
  }

  if (domain === 'audio' || domain === 'transcription') {
    if (/NotAllowedError|Permission denied|permission.*denied/i.test(raw)) {
      return '未获得麦克风访问权限，请在系统设置中允许访问'
    }
    if (/NotFoundError|Requested device not found|no.*device.*found|未找到.*设备/i.test(raw)) {
      return '未检测到可用的音频设备，请检查设备连接后重试'
    }
    if (/NotReadableError|device in use|could not start audio source/i.test(raw)) {
      return '音频设备正被其他程序占用，请关闭占用后重试'
    }
  }

  if (domain === 'shortcut') {
    if (/already registered|register.*hotkey|shortcut.*in use|hot\s*key/i.test(raw)) {
      return '快捷键已被其他程序占用，请更换组合键'
    }
    if (/invalid.*shortcut|parse.*shortcut|unsupported.*key/i.test(raw)) {
      return '不支持该快捷键组合，请重新录制'
    }
  }

  return null
}

function mapCommonClientError(raw: string): string | null {
  if (!raw) return null

  if (/__TAURI_INTERNALS__|not.*tauri|only supported in desktop|tauri.*invoke/i.test(raw)) {
    return '该功能仅支持在桌面客户端中使用'
  }
  if (/os error 10048|address already in use|EADDRINUSE/i.test(raw)) {
    return '本地端口已被其他程序占用，请更换端口或关闭冲突程序后重试'
  }
  if (/os error 10061|connection refused|ECONNREFUSED/i.test(raw)) {
    return '无法连接目标本地服务，请确认对应程序已启动'
  }
  if (/os error 5\b|access is denied|permission denied|EACCES|EPERM/i.test(raw)) {
    return '系统权限不足，请检查文件或目录访问权限后重试'
  }
  if (/os error [23]\b|ENOENT|no such file|cannot find the path|system cannot find the file/i.test(raw)) {
    return '未找到指定的文件或目录，请确认路径是否存在'
  }
  if (/\bAbortError\b/i.test(raw)) {
    return '请求已取消'
  }
  if (/timed?\s*out|ETIMEDOUT/i.test(raw)) {
    return '请求超时，请检查网络连接或服务状态后重试'
  }
  if (/ECONNRESET|socket hang up|connection reset|broken pipe|EPIPE/i.test(raw)) {
    return '连接意外中断，请稍后重试'
  }
  if (/ENOTFOUND|dns|network error|failed to fetch|load failed|network request failed/i.test(raw)) {
    return '网络连接失败，请检查网络设置后重试'
  }
  if (/invalid regular expression|unterminated group|nothing to repeat/i.test(raw)) {
    return '正则表达式语法有误，请检查后重试'
  }
  if (/unexpected token|unexpected end of json|json\.parse|serde_json|expected property name|invalid json/i.test(raw)) {
    return '数据格式不正确，请检查 JSON 内容是否完整有效'
  }

  const httpMatch = /\bHTTP\s*(\d{3})\b/i.exec(raw)
  if (httpMatch) {
    const status = Number(httpMatch[1])
    if (status === 401) return '登录状态已失效，请重新登录'
    if (status === 403) return '暂无操作权限'
    if (status === 404) return '请求的资源不存在'
    if (status === 408) return '请求超时，请稍后重试'
    if (status === 412 || status === 429) return '操作过于频繁或触发限制，请稍后重试'
    if (status >= 500) return '服务暂时不可用，请稍后重试'
    return '网络请求失败，请稍后重试'
  }

  return null
}

/**
 * 将桌面客户端的底层异常（Tauri / Rust / OBS / VTS / B站 / 音频 / 语音转写等）
 * 统一映射为面向用户的可读中文提示，彻底拦截英文堆栈、close code 与底层错误码。
 */
export function getClientErrorMessage(
  error: unknown,
  fallback = '操作失败，请稍后重试',
  domain: ClientErrorDomain = 'generic',
): string {
  if (error instanceof QueryRequestError) {
    if (error.kind === 'aborted') return '请求已取消'
    if (error.kind === 'timeout') return '请求超时，请检查网络连接或服务状态后重试'
  }
  if ((typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')) {
    return '请求已取消'
  }

  const raw = extractRawErrorMessage(error)
  const code = extractErrorCode(error)

  const domainMapped = mapDomainSpecificError(raw, code, domain)
  if (domainMapped) return domainMapped

  const commonMapped = mapCommonClientError(raw)
  if (commonMapped) return commonMapped

  if (raw) {
    const cleaned = raw.replace(TRAILING_CODE_SUFFIX_RE, '').replace(TRAILING_HTTP_SUFFIX_RE, '').trim()
    if (!cleaned || CLIENT_TECHNICAL_NOISE_RE.test(cleaned)) {
      return fallback
    }
    if (isSafeUserErrorMessage(cleaned)) {
      return cleaned
    }
  }

  return getUserErrorMessage(error, fallback)
}

/**
 * 拼接操作前缀与映射后的客户端可读错误信息，避免重复前缀或泄露原始异常。
 */
export function formatClientError(
  prefix: string,
  error: unknown,
  domain: ClientErrorDomain = 'generic',
  fallback = '请稍后重试',
): string {
  const cleanPrefix = prefix.trim().replace(/[:：]+$/, '')
  const detail = getClientErrorMessage(error, '', domain)
  if (!detail || detail === cleanPrefix) {
    return fallback ? `${cleanPrefix}，${fallback}` : cleanPrefix
  }
  if (detail.startsWith(`${cleanPrefix}：`) || detail.startsWith(`${cleanPrefix}:`)) {
    return detail.replace(/^([^:：]+):/, '$1：')
  }
  return `${cleanPrefix}：${detail}`
}
