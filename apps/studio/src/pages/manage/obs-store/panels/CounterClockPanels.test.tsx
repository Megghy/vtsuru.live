import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { ClockWidget } from '../../../../../../obs/src/widgets/clock-widget'
import { CounterWidget } from '../../../../../../obs/src/widgets/counter-widget'
import type { ObsWidgetRenderProps } from '../../../../../../obs/src/widgets/widget-types'
import { ClockPanel, CounterPanel } from './CounterClockPanels'

function mountWidget(widgetId: 'counter' | 'clock', initial: Record<string, unknown>) {
  const actions = new Set<(action: Record<string, unknown>) => void>()
  const subscribeAction: NonNullable<ObsWidgetRenderProps['subscribeAction']> = (listener) => {
    actions.add(listener)
    return () => actions.delete(listener)
  }
  const sendAction = vi.fn((action: Record<string, unknown>) => {
    for (const listener of actions) listener(action)
  })
  const writes = vi.fn<(patch: Record<string, unknown>) => void>()
  const Panel = widgetId === 'counter' ? CounterPanel : ClockPanel
  const Widget = widgetId === 'counter' ? CounterWidget : ClockWidget

  function Harness() {
    const [state, setState] = useState(initial)
    const patchState = (patch: Record<string, unknown>) =>
      setState((previous) => ({ ...previous, ...patch }))
    return (
      <>
        <Panel
          state={state}
          userId="123"
          channel="test"
          isDemoMode
          patchState={patchState}
          pushState={async () => {}}
          pushPatch={async (patch) => {
            writes(patch)
            patchState(patch)
          }}
          sendAction={sendAction}
        />
        <section aria-label="OBS">
          <Widget
            widgetId={widgetId}
            config={state}
            runtime={{}}
            subscribeAction={subscribeAction}
          />
        </section>
      </>
    )
  }

  render(<Harness />)
  const overlay = screen.getByRole('region', { name: 'OBS' })
  return { overlay, preview: within(overlay), sendAction, writes }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('applies counter actions once, lets text inputs handle typing and lays out prefix and target', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const { overlay, preview, sendAction, writes } = mountWidget('counter', {
    count: 2,
    title: '挑战测试',
    prefix: 'RUNS',
    suffix: '次',
    target: 10,
    showProgress: true,
    theme: 'minimal',
  })
  expect(preview.getByText('RUNS').parentElement?.textContent).toBe('RUNS挑战测试')
  expect(preview.getByText('2').parentElement?.textContent).toBe('2/ 10次')

  fireEvent.click(screen.getByRole('button', { name: '+5' }))
  expect(writes).toHaveBeenLastCalledWith({ count: 7 })
  expect(preview.getByText('7')).toBeTruthy()
  expect(overlay.querySelector('[style*="scaleX(0.7)"]')).toBeTruthy()

  fireEvent.keyDown(window, { key: '=' })
  expect(preview.getByText('8')).toBeTruthy()
  fireEvent.keyDown(screen.getByDisplayValue('挑战测试'), { key: '-' })
  expect(preview.getByText('8')).toBeTruthy()
  fireEvent.keyDown(window, { key: '-' })
  expect(preview.getByText('7')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '归零' }))
  expect(preview.getByText('0')).toBeTruthy()
  expect(sendAction.mock.calls.map(([action]) => action.type)).toEqual([
    'INCREMENT',
    'INCREMENT',
    'DECREMENT',
    'RESET',
  ])
})

it('retains countdown elapsed time through pause/resume, completion and a fresh preset', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 3, 12, 0, 0) })
  const { overlay, preview, writes } = mountWidget('clock', {
    mode: 'countdown',
    theme: 'casio',
    title: '演出时钟',
    subtitle: '直播预告',
    timerEndText: '正式开播',
    countdownDuration: 5,
    showSeconds: false,
    bgColor: '#123456',
    bgOpacity: 0,
  })
  expect(preview.getByText('直播预告')).toBeTruthy()
  expect(preview.getByText('05')).toBeTruthy()
  expect((overlay.firstElementChild as HTMLElement).style.opacity).toBe('')

  fireEvent.click(screen.getByRole('button', { name: '开始' }))
  act(() => {
    vi.advanceTimersByTime(2000)
  })
  fireEvent.click(screen.getByRole('button', { name: '暂停' }))
  expect(writes).toHaveBeenLastCalledWith({
    timerRunning: false,
    timerStartTime: 0,
    timerElapsed: 2000,
  })
  expect(preview.getByText('03')).toBeTruthy()
  expect(overlay.querySelector('[style*="scaleX(0.4)"]')).toBeTruthy()
  act(() => {
    vi.advanceTimersByTime(5000)
  })
  expect(preview.getByText('03')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '开始' }))
  act(() => {
    vi.advanceTimersByTime(3000)
  })
  const endedMessage = preview.getByText('正式开播')
  expect(endedMessage.closest('.shadow-2xl')).toBe(overlay.firstElementChild)
  expect(endedMessage.closest('[hidden]')).toBeNull()
  expect(overlay.querySelector('[style*="scaleX(1)"]')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: /^3 分钟$/ }))
  expect(writes).toHaveBeenLastCalledWith({
    countdownDuration: 180,
    targetTimestamp: 0,
    timerRunning: false,
    timerStartTime: 0,
    timerElapsed: 0,
  })
  expect(preview.queryByText('正式开播')).toBeNull()
  expect(preview.getByText('03')).toBeTruthy()
})
