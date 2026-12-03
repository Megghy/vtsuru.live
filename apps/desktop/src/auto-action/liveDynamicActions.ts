import { deleteBiliDynamic, publishBiliTextDynamic, toggleTopBiliDynamic } from '../api/biliLiveApi'
import { biliAccountStore } from '../stores/biliAccountStore'
import { desktopKvGet, desktopKvRemove, desktopKvSet } from '../tauri/storage'
import type { ActionConfig } from './types'

const pending = new Map<number, Promise<string>>()

async function withMainAccount(operation: (cookie: string, key: string) => Promise<string>) {
  const account = biliAccountStore.getState().getMainAccount()
  if (!account?.isValid) throw new Error('操作动态需要有效的 B 站主账号')

  const run = () => operation(account.cookie, `autoAction.liveDynamic.${account.mid}`)
  const task = (pending.get(account.mid) ?? Promise.resolve()).then(run, run)
  pending.set(account.mid, task)
  try {
    return await task
  } finally {
    if (pending.get(account.mid) === task) pending.delete(account.mid)
  }
}

export function publishLiveDynamic(text: string, config: ActionConfig): Promise<string> {
  if (!text.trim()) throw new Error('动态内容不能为空')
  return withMainAccount(async (cookie, key) => {
    const id = await publishBiliTextDynamic(cookie, text.trim())
    if (!id) throw new Error('发布动态后未收到动态 ID')
    if (config.dynamicRecordAsLivePost !== false) await desktopKvSet(key, id)
    if (config.dynamicPinOnPublish) await toggleTopBiliDynamic(cookie, id, true)
    return id
  })
}

export function deleteLiveDynamic(): Promise<string> {
  return withMainAccount(async (cookie, key) => {
    const id = await desktopKvGet<string>(key)
    if (!id) throw new Error('当前账号没有可清理的开播动态')
    await deleteBiliDynamic(cookie, id)
    await desktopKvRemove(key)
    return id
  })
}
