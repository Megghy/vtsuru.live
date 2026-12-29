import { describe, expect, it } from 'vitest'

import { QueryRequestError } from '@/api/query'
import { formatClientError, getClientErrorMessage } from '../clientError'

describe('clientError', () => {
  it('maps OBS WebSocket errors to clear Chinese guidance', () => {
    expect(getClientErrorMessage({ code: 4009, message: 'Authentication failed.' }, '连接失败', 'obs')).toBe(
      'OBS 连接密码不正确，请核对后重试',
    )
    expect(getClientErrorMessage(new Error('connect ECONNREFUSED 127.0.0.1:4455'), '连接失败', 'obs')).toBe(
      '无法连接到 OBS，请确认 OBS 已启动并开启 WebSocket 服务',
    )
    expect(getClientErrorMessage(new Error('Socket closed with close code 1006'), '连接失败', 'obs')).toBe(
      'OBS 连接已断开，请确认 OBS 已启动并重新连接',
    )
  })

  it('maps VTube Studio errors to clear Chinese guidance', () => {
    expect(getClientErrorMessage({ data: { errorID: 50 }, message: 'User rejected' }, '连接失败', 'vts')).toContain(
      'VTube Studio 拒绝了插件授权',
    )
    expect(getClientErrorMessage(new Error('API is not enabled in VTube Studio'), '连接失败', 'vts')).toContain(
      '未开启插件 API',
    )
  })

  it('maps Tauri, OS, JSON, regex, and HTTP errors without leaking raw details', () => {
    expect(getClientErrorMessage('Address already in use (os error 10048)')).toBe(
      '本地端口已被其他程序占用，请更换端口或关闭冲突程序后重试',
    )
    expect(getClientErrorMessage('Access is denied. (os error 5)')).toBe(
      '系统权限不足，请检查文件或目录访问权限后重试',
    )
    expect(getClientErrorMessage('SyntaxError: Unexpected token } in JSON at position 12')).toBe(
      '数据格式不正确，请检查 JSON 内容是否完整有效',
    )
    expect(getClientErrorMessage('Invalid regular expression: /[/: Unterminated character class')).toBe(
      '正则表达式语法有误，请检查后重试',
    )
    expect(getClientErrorMessage('B站接口 HTTP 412: precondition failed')).toBe(
      '操作过于频繁或触发限制，请稍后重试',
    )
  })

  it('maps QueryRequestError and AbortError accurately without conflating cancel and timeout', () => {
    expect(getClientErrorMessage(new QueryRequestError('aborted', 'Request aborted'))).toBe('请求已取消')
    expect(getClientErrorMessage(new QueryRequestError('timeout', 'Request timed out'))).toBe(
      '请求超时，请检查网络连接或服务状态后重试',
    )
    expect(getClientErrorMessage(new DOMException('The operation was aborted.', 'AbortError'))).toBe('请求已取消')
    expect(getClientErrorMessage('AbortError: signal is aborted without reason')).toBe('请求已取消')
    expect(getClientErrorMessage('connect ETIMEDOUT 1.2.3.4:443')).toBe('请求超时，请检查网络连接或服务状态后重试')
  })

  it('strips trailing error codes from safe Chinese messages', () => {
    expect(getClientErrorMessage(new Error('直播间标题包含敏感词 (code: 1001)'), '修改失败', 'bili')).toBe(
      '直播间标题包含敏感词',
    )
  })

  it('falls back cleanly for untranslated raw English errors', () => {
    expect(getClientErrorMessage(new Error('panic at src/main.rs:42: unwrap on None'), '启动服务失败')).toBe(
      '启动服务失败',
    )
    expect(getClientErrorMessage(new Error('同步失败: WebSocket closed unexpectedly'), '同步失败')).toBe('同步失败')
    expect(getClientErrorMessage(new Error('连接失败: panicked at src/rpc.rs:10'), '连接失败')).toBe('连接失败')
    expect(formatClientError('保存配置失败', new Error('unexpected internal failure'))).toBe('保存配置失败，请稍后重试')
    expect(formatClientError('连接 OBS 失败', new Error('Authentication failed'), 'obs')).toBe(
      '连接 OBS 失败：OBS 连接密码不正确，请核对后重试',
    )
  })
})
