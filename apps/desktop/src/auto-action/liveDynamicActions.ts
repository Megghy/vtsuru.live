import { deleteBiliDynamic, publishBiliTextDynamic, toggleTopBiliDynamic } from '../api/biliLiveApi'
import { biliAccountStore, type BiliAccountItem } from '../stores/biliAccountStore'
import { desktopAuthStore } from '../stores/desktopAuthStore'
import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'
import type { ActionConfig } from './types'

interface LiveDynamicSettings {
  autoPublishOnLiveStart: boolean
  liveStartTemplate: string
  pinLiveStartDynamic: boolean
  autoDeleteOnLiveEnd: boolean
  restoreTopDynamicId: string
}

interface LiveDynamicState extends LiveDynamicSettings {
  lastLiveDynamicId: string
  pendingTopDynamicId: string
}

const defaults: LiveDynamicState = {
  autoPublishOnLiveStart: false,
  liveStartTemplate: '开播啦！今天直播：{title}\n直播间传送门：https://live.bilibili.com/{roomId}',
  pinLiveStartDynamic: false,
  autoDeleteOnLiveEnd: false,
  restoreTopDynamicId: '',
  lastLiveDynamicId: '',
  pendingTopDynamicId: '',
}

const legacyKey = 'Client.BiliDynamicAutomation'
const pending = new Map<number, Promise<unknown>>()

function requireMainAccount() {
  const account = biliAccountStore.getState().getMainAccount()
  if (!account?.isValid) throw new Error('操作动态需要有效的 B 站主账号')
  return account
}

async function readState(mid: number, key: string): Promise<LiveDynamicState> {
  const stored = await desktopKvGet<LiveDynamicState | string>(key)
  if (stored && typeof stored !== 'string') return stored

  const { account } = desktopAuthStore.getState()
  if (account?.biliUserId === mid) {
    const ownerKey = `${legacyKey}.migratedTo`
    const owner = await desktopKvGet<number>(ownerKey)
    if (owner === null || owner === mid) {
      const previous = await readPreviousDesktopKv<Partial<LiveDynamicState>>(legacyKey)
      if (previous) {
        const migrated = { ...defaults, ...previous }
        if (stored) migrated.lastLiveDynamicId = stored
        await desktopKvSet(ownerKey, mid)
        await desktopKvSet(key, migrated)
        return migrated
      }
    }
  }

  return { ...defaults, lastLiveDynamicId: typeof stored === 'string' ? stored : '' }
}

async function withLiveDynamic<T>(
  account: BiliAccountItem,
  operation: (
    state: LiveDynamicState,
    save: (state: LiveDynamicState) => Promise<void>,
  ) => Promise<T>,
): Promise<T> {
  const key = `autoAction.liveDynamic.${account.mid}`
  const run = async () =>
    operation(await readState(account.mid, key), (state) => desktopKvSet(key, state))
  const task = (pending.get(account.mid) ?? Promise.resolve()).then(run, run)
  pending.set(account.mid, task)
  try {
    return await task
  } finally {
    if (pending.get(account.mid) === task) pending.delete(account.mid)
  }
}

export function readLiveDynamicSettings(account: BiliAccountItem) {
  return withLiveDynamic(account, async (state) => state)
}

export function updateLiveDynamicSettings(
  account: BiliAccountItem,
  patch: Partial<LiveDynamicSettings>,
) {
  return withLiveDynamic(account, async (state, save) => {
    const next = { ...state, ...patch }
    if (!next.liveStartTemplate.trim()) throw new Error('开播动态模板不能为空')
    next.restoreTopDynamicId = next.restoreTopDynamicId.trim()
    if (next.restoreTopDynamicId && !/^\d+$/.test(next.restoreTopDynamicId)) {
      throw new Error('请输入有效的恢复置顶动态 ID')
    }
    await save(next)
    return next
  })
}

async function publish(
  cookie: string,
  text: string,
  pin: boolean,
  record: (id: string) => Promise<void>,
) {
  if (!text.trim()) throw new Error('动态内容不能为空')
  const id = await publishBiliTextDynamic(cookie, text.trim())
  if (!id) throw new Error('发布动态后未收到动态 ID')
  await record(id)
  if (pin) {
    try {
      await toggleTopBiliDynamic(cookie, id, true)
    } catch (error) {
      throw new Error(`动态 ${id} 已发布，置顶失败：${(error as Error).message}`, { cause: error })
    }
  }
  return id
}

export function publishLiveDynamic(text: string, config: ActionConfig): Promise<string> {
  const { dynamicPinOnPublish, dynamicRecordAsLivePost } = config
  const account = requireMainAccount()
  return withLiveDynamic(account, (state, save) =>
    publish(account.cookie, text, dynamicPinOnPublish ?? state.pinLiveStartDynamic, async (id) => {
      if (dynamicRecordAsLivePost !== false) await save({ ...state, lastLiveDynamicId: id })
    }),
  )
}

export function publishOnLiveStart(account: BiliAccountItem, title: string, roomId: number) {
  const name = desktopAuthStore.getState().account?.name ?? account.name
  const values = { title: title || name || '直播中', roomId: String(roomId), uname: name }
  return withLiveDynamic(account, async (state, save) => {
    if (!state.autoPublishOnLiveStart) return null
    const text = state.liveStartTemplate.replace(
      /\{(title|roomId|uname)\}/g,
      (_, key: keyof typeof values) => values[key],
    )
    return publish(account.cookie, text, state.pinLiveStartDynamic, (id) =>
      save({ ...state, lastLiveDynamicId: id }),
    )
  })
}

export function cleanupLiveDynamic(account: BiliAccountItem, automatic = false) {
  return withLiveDynamic(account, async (state, save) => {
    if (automatic && !state.autoDeleteOnLiveEnd) return null
    const { lastLiveDynamicId } = state
    const restoreId = (lastLiveDynamicId && state.restoreTopDynamicId) || state.pendingTopDynamicId
    if (!lastLiveDynamicId && !restoreId) return null
    if (lastLiveDynamicId) {
      await deleteBiliDynamic(account.cookie, lastLiveDynamicId)
      await save({ ...state, lastLiveDynamicId: '', pendingTopDynamicId: restoreId })
    }
    if (restoreId) {
      try {
        await toggleTopBiliDynamic(account.cookie, restoreId, true)
      } catch (error) {
        throw new Error(`开播动态已清理，恢复置顶失败：${(error as Error).message}`, {
          cause: error,
        })
      }
      await save({ ...state, lastLiveDynamicId: '', pendingTopDynamicId: '' })
    }
    return { deletedId: lastLiveDynamicId, restoredId: restoreId }
  })
}

export async function deleteLiveDynamic(): Promise<string> {
  const result = await cleanupLiveDynamic(requireMainAccount())
  if (!result) throw new Error('当前账号没有可清理的开播动态')
  return [
    result.deletedId && `已删除开播动态 ${result.deletedId}`,
    result.restoredId && `已恢复置顶动态 ${result.restoredId}`,
  ]
    .filter(Boolean)
    .join('，')
}

export function removeRecentDynamic(account: BiliAccountItem, id: string) {
  return withLiveDynamic(account, async (state, save) => {
    await deleteBiliDynamic(account.cookie, id)
    if (state.lastLiveDynamicId === id) await save({ ...state, lastLiveDynamicId: '' })
  })
}
