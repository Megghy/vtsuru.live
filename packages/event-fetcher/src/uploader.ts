import { encodeClientUpload, takeBatch } from './upload'
import type { ClientUploadPayload } from './upload'
import { ErrorCodes, FETCHER_VERSION, isNewerVersion } from './version'

export interface UploadResponse {
  Success: boolean
  Message: string
  Version?: string
  EventCount?: number
}

export interface Uploader {
  flush: () => Promise<boolean>
}

export function createUploader(input: {
  queue: string[]
  errors: Map<string, string>
  invoke: (bytes: Uint8Array) => Promise<UploadResponse>
  onRoomChange: (code: string) => void
  useCookie: () => boolean
  osInfo: string
  version?: string
  sleep?: (ms: number) => Promise<void>
  log?: (message: string) => void
}) {
  let failCount = 0
  let roomCode = ''
  let uploading = false
  let standby = false
  let loggedNewVersion = ''
  const version = input.version ?? FETCHER_VERSION
  const sleep = input.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)))
  const log = input.log ?? (() => undefined)

  const uploader: Uploader = {
    async flush() {
      if (uploading) return false
      uploading = true
      let ok = false
      try {
        const batch = takeBatch(input.queue)
        const payload: ClientUploadPayload = {
          Events: batch,
          Error: Object.fromEntries(input.errors),
          CurrentVersion: version,
          OSInfo: input.osInfo,
          UseCookie: input.useCookie(),
        }
        const response = await input.invoke(encodeClientUpload(payload))
        if (!response.Success) {
          log(`[上传] 失败: ${response.Message || '未知错误'}`)
          return false
        }
        failCount = 0
        input.errors.delete(ErrorCodes.UNABLE_UPLOAD_EVENT)
        if (batch.length > 0) {
          input.queue.splice(0, batch.length)
          log(`[上传] 已发送 ${batch.length} 条事件`)
        }
        const isStandby = response.Message === 'standby'
        if (isStandby) {
          if (!standby) {
            standby = true
            log('[上传] 当前实例处于让位状态 (standby)')
          }
        } else {
          if (standby) {
            standby = false
            log('[上传] 已恢复为主采集实例')
          }
          if (roomCode && response.Message && response.Message !== roomCode) input.onRoomChange(response.Message)
          else if (response.Version && isNewerVersion(response.Version, version)) {
            input.errors.set(ErrorCodes.NEW_VERSION, `发现新版本: ${response.Version}`)
            if (loggedNewVersion !== response.Version) {
              loggedNewVersion = response.Version
              log(`发现新版本: ${response.Version}`)
            }
          } else {
            loggedNewVersion = ''
            input.errors.delete(ErrorCodes.NEW_VERSION)
          }
          if (response.Message) roomCode = response.Message
        }
        ok = true
      } catch (error) {
        failCount += 1
        log(`[上传] 上传事件失败: ${error instanceof Error ? error.message : String(error)}`)
        if (failCount > 5) input.errors.set(ErrorCodes.UNABLE_UPLOAD_EVENT, '无法发送事件, 请检查网络情况')
      } finally {
        uploading = false
      }
      if (ok && input.queue.length > 0) {
        await sleep(450)
        await uploader.flush()
      }
      return ok
    },
  }
  return uploader
}

export function shouldUpload(queueLength: number, elapsedMs: number, emptyIntervalMs = 60_000) {
  return queueLength > 0 || elapsedMs >= emptyIntervalMs
}
