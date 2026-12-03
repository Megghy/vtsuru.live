import { createOwnedShortcuts } from '../tauri/ownedShortcuts'

export interface ExpressionShortcut {
  id: string
  hotkey: string
  hotkeyMode: 'toggle' | 'hold' | 'timed'
  durationMs: number
}

export function createPngtuberShortcuts(options: {
  current: () => string
  enabled: () => boolean
  control: (expressionId: string, durationMs: number) => Promise<void>
  onError: (error: unknown) => void
}) {
  const owned = createOwnedShortcuts()
  const pressed = new Set<string>()
  const holds = new Map<string, { id: string; previous: string }>()
  let queue = Promise.resolve()

  function enqueue(action: () => Promise<void>) {
    queue = queue
      .then(async () => {
        if (options.enabled()) await action()
      })
      .catch(options.onError)
  }

  async function releaseHold(key: string) {
    const held = holds.get(key)
    if (!held) return
    const last = [...holds.keys()].at(-1) === key
    holds.delete(key)
    for (const value of holds.values()) {
      if (value.previous === held.id) value.previous = held.previous
    }
    if (last) await options.control(held.previous, 0)
  }

  async function activate(expression: ExpressionShortcut) {
    const { id, hotkey, hotkeyMode, durationMs } = expression
    const current = options.current()
    if (hotkeyMode === 'hold') {
      const previous = [...holds.values()].at(-1)?.id ?? current
      await options.control(id, 0)
      holds.set(hotkey, { id, previous })
    } else {
      await options.control(
        hotkeyMode === 'toggle' && current === id ? '' : id,
        hotkeyMode === 'timed' ? durationMs : 0,
      )
    }
  }

  function register(expressions: ExpressionShortcut[]) {
    return owned.replace(
      expressions
        .filter(({ hotkey }) => hotkey)
        .map((expression) => ({
          shortcut: expression.hotkey,
          handler: ({ state }) => {
            if (!options.enabled()) return
            const key = expression.hotkey
            if (state === 'Released') {
              if (pressed.delete(key)) enqueue(() => releaseHold(key))
            } else if (!pressed.has(key)) {
              pressed.add(key)
              enqueue(() => activate(expression))
            }
          },
        })),
    )
  }

  async function dispose() {
    pressed.clear()
    await Promise.all([owned.dispose(), queue])
    const first = holds.values().next().value
    holds.clear()
    if (first) await options.control(first.previous, 0)
  }

  return { register, dispose }
}
