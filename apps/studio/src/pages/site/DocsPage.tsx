import { useParams } from '@tanstack/react-router'
import {
  Button,
  ScrollArea,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
} from '@vtsuru/ui'
import { Menu, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { useEffect, useState } from 'react'

import { PublicSiteHeader } from '../../layout/PublicSiteHeader'
import { DocsArticleView } from './docs/DocsArticleView'
import { DocsIndexView } from './docs/DocsIndexView'
import { DocsSearchDialog } from './docs/DocsSearchDialog'
import { DocsSidebarNav } from './docs/DocsSidebarNav'

export default function DocsPage() {
  const params = useParams({ strict: false }) as { _splat?: string }
  const splat = (params._splat ?? '').replace(/^\/+|\/+$/g, '')

  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      setSearchOpen(true)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <div className="border-b border-border/70 bg-muted/25">
        <div className="mx-auto flex h-11 w-full max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="outline"
              size="icon-xs"
              className="lg:hidden shrink-0"
              aria-label="打开文档目录"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="size-4" />
            </Button>

            <SimpleTooltip content={sidebarOpen ? '收起侧边目录' : '展开侧边目录'}>
              <Button
                variant="ghost"
                size="icon-xs"
                className="hidden lg:inline-flex shrink-0 text-muted-foreground"
                aria-label={sidebarOpen ? '收起侧边目录' : '展开侧边目录'}
                onClick={() => setSidebarOpen((prev) => !prev)}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="size-4" />
                ) : (
                  <PanelLeftOpen className="size-4" />
                )}
              </Button>
            </SimpleTooltip>

            <span className="text-xs font-medium text-muted-foreground truncate">
              使用说明书与配置参考
            </span>
          </div>

          <Button
            variant="outline"
            size="xs"
            className="gap-1.5 text-muted-foreground sm:w-52 justify-between"
            onClick={() => setSearchOpen(true)}
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="size-3.5" />
              <span className="hidden sm:inline">搜索文档...</span>
            </span>
            <kbd className="hidden sm:inline-flex h-4 items-center rounded border border-border bg-muted px-1 font-mono text-[10px]">
              /
            </kbd>
          </Button>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1400px] flex-1 min-w-0">
        {sidebarOpen ? (
          <aside className="hidden lg:flex w-[256px] shrink-0 border-r border-border">
            <div className="sticky top-14 h-[calc(100vh-3.5rem)] w-full flex flex-col">
              <ScrollArea className="flex-1 min-w-0">
                <DocsSidebarNav activeSlug={splat} />
              </ScrollArea>
            </div>
          </aside>
        ) : null}

        <main className="flex-1 min-w-0">
          {splat ? (
            <DocsArticleView slug={splat} />
          ) : (
            <DocsIndexView onOpenSearch={() => setSearchOpen(true)} />
          )}
        </main>
      </div>

      <Sheet
        open={mobileNavOpen}
        onOpenChange={setMobileNavOpen}
      >
        <SheetContent
          side="left"
          className="w-[272px] p-0 flex flex-col gap-0"
        >
          <SheetHeader className="border-b border-border px-4 py-3 text-left">
            <SheetTitle className="text-sm font-semibold">文档目录</SheetTitle>
          </SheetHeader>
          <ScrollArea className="flex-1 min-w-0">
            <DocsSidebarNav
              activeSlug={splat}
              onNavigate={() => setMobileNavOpen(false)}
            />
          </ScrollArea>
        </SheetContent>
      </Sheet>

      <DocsSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
      />
    </div>
  )
}
