import { usePlatform } from '@vtsuru/platform'
import { Button, Toaster } from '@vtsuru/ui'
import { useState } from 'react'

export function App() {
  const platform = usePlatform()
  const [connected, setConnected] = useState(false)

  return (
    <main
      data-host="desktop"
      className="min-h-screen flex-center flex-col gap-3 p-6 bg-background text-foreground"
    >
      <h1 className="text-base font-semibold">VTsuru Desktop Host</h1>
      <p className="text-xs text-muted-foreground">Runtime: {platform.runtime}</p>
      <Button
        variant={connected ? 'secondary' : 'primary'}
        onClick={() => setConnected((prev) => !prev)}
      >
        {connected ? 'Connected' : 'Connect Fetcher'}
      </Button>
      <Toaster richColors />
    </main>
  )
}
