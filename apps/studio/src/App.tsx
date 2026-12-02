import { usePlatform } from '@vtsuru/platform'
import { Button, Toaster, toast } from '@vtsuru/ui'
import { atom, useAtom } from 'jotai'

const workspaceCounterAtom = atom(0)

export function App() {
  const platform = usePlatform()
  const [count, setCount] = useAtom(workspaceCounterAtom)

  const handleClick = () => {
    const next = count + 1
    setCount(next)
    toast.success(`Studio ready (${next})`)
  }

  return (
    <main
      data-host="studio"
      className="min-h-screen flex-center flex-col gap-3 p-6 bg-background text-foreground"
    >
      <h1 className="text-base font-semibold">VTsuru Studio Host</h1>
      <p className="text-xs text-muted-foreground">Runtime: {platform.runtime}</p>
      <Button onClick={handleClick}>Counter: {count}</Button>
      <Toaster richColors />
    </main>
  )
}
