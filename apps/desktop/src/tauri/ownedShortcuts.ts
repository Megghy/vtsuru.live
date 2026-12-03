import {
  isRegistered,
  register,
  unregister,
  type ShortcutEvent,
} from '@tauri-apps/plugin-global-shortcut'

interface Binding {
  shortcut: string
  handler: (event: ShortcutEvent) => void
}

let registrationQueue = Promise.resolve()

export function createOwnedShortcuts() {
  const owned = new Set<string>()

  async function clear() {
    if (!owned.size) return
    await unregister([...owned])
    owned.clear()
  }

  function replace(bindings: Binding[], strict = true) {
    const task = registrationQueue.then(async () => {
      await clear()
      const failures: string[] = []
      for (const { shortcut, handler } of bindings) {
        try {
          if (await isRegistered(shortcut)) throw new Error(`快捷键已被占用：${shortcut}`)
          await register(shortcut, handler)
          owned.add(shortcut)
        } catch (error) {
          if (strict) {
            await clear()
            throw error
          }
          failures.push(`${shortcut}：${error instanceof Error ? error.message : String(error)}`)
        }
      }
      return failures
    })
    registrationQueue = task.then(
      () => {},
      () => {},
    )
    return task
  }

  return { replace, dispose: () => replace([]) }
}
