import { describe, expect, it } from 'vitest'

import { shouldIgnoreSentryMessage } from '@/shared/services/sentry'

describe('shouldIgnoreSentryMessage', () => {
  it('忽略 SignalR 连接超时、握手取消与建连失败噪音', () => {
    expect(
      shouldIgnoreSentryMessage(
        'WebSocket failed to connect. The connection could not be found on the server',
      ),
    ).toBe(true)
    expect(shouldIgnoreSentryMessage('Server returned handshake error: Handshake was canceled.')).toBe(true)
    expect(
      shouldIgnoreSentryMessage(
        "Server returned an error on close: Connection closed with an error. OperationCanceledException: Client hasn't sent a message/ping within the configured ClientTimeoutInterval.",
      ),
    ).toBe(true)
  })

  it('不误伤普通业务异常', () => {
    expect(shouldIgnoreSentryMessage('TypeError: Map.groupBy is not a function')).toBe(false)
  })
})
