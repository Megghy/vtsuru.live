import { createMemoryHistory } from '@tanstack/react-router'
import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { DEMO_CODE } from './openLiveAuth'
import { OpenLiveSession, useOpenLiveController } from './openLiveSession'

const mocks = vi.hoisted(() => ({ useRouter: vi.fn(), connect: vi.fn() }))

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useRouter: mocks.useRouter,
}))
vi.mock('@vtsuru/ui', () => ({ toast: { success: vi.fn() } }))
vi.mock('../../realtime/useStudioDanmakuBridge', async () => {
  const { useState } = await import('react')
  return {
    useStudioDanmakuBridge: ({ externalAuth }: { externalAuth: { Code: string } | null }) => {
      const [code] = useState(externalAuth?.Code)
      const uid = code === 'signed-a' ? 812001 : code === 'signed-b' ? 812002 : undefined
      return {
        status: uid ? 'connected' : 'idle',
        sessionInfo: uid ? { anchor_info: { uid } } : null,
        connect: mocks.connect,
        onEvent: () => () => {},
      }
    },
  }
})

function wrapper({ children }: { children: ReactNode }) {
  return <OpenLiveSession>{children}</OpenLiveSession>
}

afterEach(cleanup)

it('replaces the bridge and its event subscriptions when startup credentials change in place', () => {
  const history = createMemoryHistory({
    initialEntries: ['/open-live/queue?Code=signed-a&CodeSign=a%2Bb%3D'],
  })
  mocks.useRouter.mockReturnValue({ history })
  const { result } = renderHook(useOpenLiveController, { wrapper })
  expect(result.current.scope).toBe('anchor:uid:812001')
  expect(result.current.searchSuffix).toBe('?Code=signed-a&CodeSign=a%2Bb%3D')
  const oldListener = vi.fn()
  const unsubscribe = result.current.bridge.onEvent(oldListener)

  act(() => result.current.applyManualAuth('invalid-code'))
  expect(result.current.scope).toBeNull()
  expect(history.location.search).toBe('?Code=invalid-code')
  result.current.emitSimulatedEvent()
  expect(oldListener).not.toHaveBeenCalled()
  unsubscribe()

  act(() => history.push('/open-live/queue?Code=signed-b'))
  expect(result.current.scope).toBe('anchor:uid:812002')
  act(() => result.current.enterDemoPreview())
  expect(result.current.scope).toBe('demo')
  expect(history.location.search).toBe(`?Code=${DEMO_CODE}`)
  act(() => history.back())
  expect(result.current.scope).toBeNull()
})
