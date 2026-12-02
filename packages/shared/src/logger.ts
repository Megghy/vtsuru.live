export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface Logger {
  debug: (message: string, data?: unknown) => void
  info: (message: string, data?: unknown) => void
  warn: (message: string, data?: unknown) => void
  error: (message: string, data?: unknown) => void
}

type LogSink = (level: LogLevel, scope: string, message: string, data?: unknown) => void

let activeSink: LogSink = (level, scope, message, data) => {
  const prefix = `[${scope}] ${message}`
  if (data === undefined) {
    console[level](prefix)
    return
  }
  console[level](prefix, data)
}

export function setLogSink(sink: LogSink): void {
  activeSink = sink
}

export function createLogger(scope: string): Logger {
  return {
    debug: (message, data) => activeSink('debug', scope, message, data),
    info: (message, data) => activeSink('info', scope, message, data),
    warn: (message, data) => activeSink('warn', scope, message, data),
    error: (message, data) => activeSink('error', scope, message, data),
  }
}
