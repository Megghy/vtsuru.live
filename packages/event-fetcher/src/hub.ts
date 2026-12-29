import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'
import type { ILogger } from '@microsoft/signalr'
import { MessagePackHubProtocol } from '@microsoft/signalr-protocol-msgpack'

import type { EventHub } from './session'

const TOKEN_QUERY_PATTERN = /([?&]token=)[^&\s.'"]+/gi

export function redactHubLog(message: string) {
  return message.replace(TOKEN_QUERY_PATTERN, '$1***')
}

export function createHubLogger(write: (message: string) => void = (msg) => console.warn(msg)): ILogger {
  return {
    log(level, message) {
      if (level < LogLevel.Warning) return
      write(`[signalr] ${redactHubLog(message)}`)
    },
  }
}

export function createSignalRHub(url: string): EventHub {
  const connection = new HubConnectionBuilder()
    .withUrl(url)
    .withAutomaticReconnect()
    .withHubProtocol(new MessagePackHubProtocol())
    .configureLogging(createHubLogger())
    .build()

  return {
    get state() {
      return connection.state === HubConnectionState.Connected ? 'connected' : 'disconnected'
    },
    start: () => connection.start(),
    stop: () => connection.stop(),
    on: (method, handler) => {
      connection.on(method, handler)
    },
    onClose: (handler) => {
      connection.onclose(handler)
    },
    onReconnecting: (handler) => {
      connection.onreconnecting(handler)
    },
    onReconnected: (handler) => {
      connection.onreconnected(() => handler())
    },
    send: (method, ...args) => connection.send(method, ...args),
    invoke: (method, ...args) => connection.invoke(method, ...args),
  }
}
