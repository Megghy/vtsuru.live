import { toast } from '@vtsuru/ui'

import { createOwnedShortcuts } from '../tauri/ownedShortcuts'
import { vtsStore, type VtsDeckTile } from './vtsStore'

function reportShortcutError(error: unknown) {
  toast.error('VTS Deck 快捷键执行失败', { description: String(error) })
}

export function startVtsDeckShortcuts() {
  const owned = createOwnedShortcuts()
  let active = true
  let revision = 0

  async function replace(tiles: VtsDeckTile[]) {
    const requestedRevision = ++revision
    try {
      const failures = await owned.replace(
        tiles.flatMap(({ id, shortcut }) => {
          const accelerator = shortcut?.trim()
          if (!accelerator) return []
          let pressed = false
          return [
            {
              shortcut: accelerator,
              handler: ({ state }: { state: string }) => {
                if (state === 'Released') {
                  pressed = false
                  return
                }
                if (state !== 'Pressed' || pressed || !active || requestedRevision !== revision)
                  return
                pressed = true
                void vtsStore.getState().runDeckTile(id).catch(reportShortcutError)
              },
            },
          ]
        }),
        false,
      )
      if (active && requestedRevision === revision && failures.length) {
        toast.error('部分 VTS Deck 快捷键注册失败', { description: failures.join('，') })
      }
    } catch (error) {
      if (active && requestedRevision === revision) {
        toast.error('VTS Deck 快捷键注册失败', { description: String(error) })
      }
    }
  }

  const unsubscribe = vtsStore.subscribe(({ deckTiles }, previous) => {
    if (deckTiles !== previous.deckTiles) void replace(deckTiles)
  })
  void replace(vtsStore.getState().deckTiles)
  return () => {
    active = false
    unsubscribe()
    void owned.dispose().catch(reportShortcutError)
  }
}
