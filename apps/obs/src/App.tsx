import { dayjs } from '@vtsuru/shared'
import { useState } from 'react'

export function App() {
  const [ticks, setTicks] = useState(0)

  return (
    <main
      data-host="obs"
      style={{
        fontFamily: 'system-ui, sans-serif',
        color: '#ffffff',
        padding: 12,
        textShadow: '0 1px 2px rgba(0,0,0,0.75)',
      }}
    >
      <div>VTsuru OBS Runtime Ready · {dayjs().format('HH:mm:ss')}</div>
      <button
        type="button"
        onClick={() => setTicks((count) => count + 1)}
      >
        Tick: {ticks}
      </button>
    </main>
  )
}
