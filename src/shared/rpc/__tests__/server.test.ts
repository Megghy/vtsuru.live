import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { createBirpc } from 'birpc'
import { expect, it, vi } from 'vitest'

import { startRpcServer } from '../server'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }))
vi.mock('birpc', () => ({ createBirpc: vi.fn() }))

it('closes all active relay connections and their birpc peers on cleanup', async () => {
  const unlisten = vi.fn()
  const close = vi.fn()
  vi.mocked(invoke).mockRejectedValue(new Error('relay already closed'))
  vi.mocked(listen).mockResolvedValue(unlisten)
  vi.mocked(createBirpc).mockReturnValue({ $close: close } as never)
  const stop = await startRpcServer({ resolveFunctions: () => ({}) as never })
  const onOpen = vi.mocked(listen).mock.calls[0][1]
  for (const connId of ['first', 'second']) {
    onOpen({ event: 'rpc://open', id: 0, payload: { conn_id: connId, origin: 'http://localhost' } })
  }
  stop()

  expect(unlisten).toHaveBeenCalledTimes(3)
  expect(close).toHaveBeenCalledTimes(2)
  expect(invoke).toHaveBeenNthCalledWith(1, 'rpc_close', { connId: 'first' })
  expect(invoke).toHaveBeenNthCalledWith(2, 'rpc_close', { connId: 'second' })
})
