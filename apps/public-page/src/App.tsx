import { usePlatform } from '@vtsuru/platform'
import { Button } from '@vtsuru/ui'
import { useState } from 'react'

export function App() {
  const platform = usePlatform()
  const [likes, setLikes] = useState(0)

  return (
    <main
      data-host="public-page"
      className="min-h-screen flex-center flex-col gap-3 p-6 bg-background text-foreground"
    >
      <h1 className="text-base font-semibold">VTsuru Public Page Host</h1>
      <p className="text-xs text-muted-foreground">Runtime: {platform.runtime}</p>
      <Button onClick={() => setLikes((value) => value + 1)}>Interactions: {likes}</Button>
    </main>
  )
}
