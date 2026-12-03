import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { mockVts } from './fixtures/vts'

const baseUrl = serveBuiltHosts(test)

test('switches the native Deck shortcuts with a profile and preserves operational shortcuts', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const callbacks = new Map<number, (event: unknown) => void>()
    const handlers = new Map<string, { id: number; index: number }>()
    const entries = new Map<string, unknown>([
      ['settings', { enableEventFetcher: false, dev_disableDanmakuClient: true }],
      [
        'client.globalShortcuts',
        [{ id: 'ops', action: 'obs_save_replay', accelerator: 'Control+Shift+4', enabled: true }],
      ],
      [
        'vts.deck',
        [
          {
            id: 'initial',
            title: '已有快捷动作',
            group: '',
            shortcut: 'Control+Shift+8',
            action: { hotkeyId: 'before' },
          },
        ],
      ],
    ])
    let callbackId = 0
    Object.assign(window, {
      isTauri: true,
      deckKeys: () => [...handlers.keys()].sort(),
      pressDeckKey: (accelerator: string, states: string[]) => {
        const handler = handlers.get(accelerator)
        if (!handler) throw new Error(`未注册 ${accelerator}`)
        for (const state of states)
          callbacks.get(handler.id)?.({ index: handler.index++, message: { state } })
      },
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback: (callback: (event: unknown) => void) => {
          callbacks.set(++callbackId, callback)
          return callbackId
        },
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          switch (command) {
            case 'plugin:store|load':
              return 1
            case 'plugin:store|get':
              return [entries.get(String(args.key)), entries.has(String(args.key))]
            case 'plugin:store|set':
              entries.set(String(args.key), args.value)
              return null
            case 'plugin:window|get_all_windows':
              return ['main']
            case 'plugin:event|listen':
              return 1
            case 'plugin:global-shortcut|is_registered':
              return handlers.has(String(args.shortcut))
            case 'plugin:global-shortcut|unregister':
              for (const shortcut of args.shortcuts as string[]) handlers.delete(shortcut)
              return null
            case 'plugin:global-shortcut|register':
              handlers.set((args.shortcuts as [string])[0], {
                id: (args.handler as { id: number }).id,
                index: 0,
              })
              return null
            default:
              return null
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    })
  })
  const requests = await mockVts(page, ({ messageType }) => {
    if (messageType === 'CurrentModelRequest')
      return { modelLoaded: true, modelID: 'native-model', modelName: '原生快捷键模型' }
  })
  await page.goto(`${baseUrl()}/client/vts`)
  await page.getByRole('button', { name: '连接 VTS', exact: true }).click()
  await expect(page.getByText(/已连接 · 原生快捷键模型/)).toBeVisible()
  const keys = () =>
    page.evaluate(() => (window as unknown as { deckKeys: () => string[] }).deckKeys())
  await expect.poll(keys).toEqual(['Control+Shift+4', 'Control+Shift+8'])
  await page.getByRole('tab', { name: '配置方案' }).click()
  const file = {
    version: 1,
    name: '快捷键方案',
    data: {
      hotkeyCustomizations: [],
      presets: [],
      macros: [],
      paramSlots: [],
      accessories: [],
      pranks: [],
      panic: { calibrateHotkeyId: '', resetPhysicsHotkeyId: '' },
      obsLink: { enabled: false, debounceMs: 150, sceneToPresetId: {} },
      deck: [
        {
          id: 'from-vue',
          type: 'hotkey',
          label: '旧版动作',
          targetId: 'after',
          shortcut: 'Control+Shift+9',
        },
      ],
    },
  }
  await page.locator('input[aria-label="配置方案 JSON 文件"]').setInputFiles({
    name: 'deck.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  })
  await page
    .getByRole('article', { name: file.name })
    .getByRole('button', { name: '应用方案' })
    .click()
  await expect.poll(keys).toEqual(['Control+Shift+4', 'Control+Shift+9'])
  await page.evaluate(() =>
    (window as unknown as { pressDeckKey: (key: string, states: string[]) => void }).pressDeckKey(
      'Control+Shift+9',
      ['Pressed', 'Pressed', 'Released', 'Pressed'],
    ),
  )
  await expect
    .poll(() =>
      requests
        .filter(({ messageType }) => messageType === 'HotkeyTriggerRequest')
        .map(({ data }) => data.hotkeyID),
    )
    .toEqual(['after', 'after'])
  await page.getByRole('tab', { name: 'VTS Deck 快捷面板' }).click()
  await page.getByRole('button', { name: '移除', exact: true }).click()
  await expect.poll(keys).toEqual(['Control+Shift+4'])
})
