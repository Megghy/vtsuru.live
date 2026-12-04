import type { Page } from '@playwright/test'

export function readDesktopSetting(page: Page, key: string): Promise<unknown> {
  return page.evaluate(async (key) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('vtsuru.desktop')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<unknown>((resolve, reject) => {
        const request = db.transaction('kv').objectStore('kv').get(key)
        request.onsuccess = () => resolve(request.result?.value)
        request.onerror = () => reject(request.error)
      })
    } finally {
      db.close()
    }
  }, key)
}
