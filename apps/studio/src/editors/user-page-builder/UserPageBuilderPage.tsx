import { normalizeCustomTsxProps } from '@vtsuru/scene-core/user-page'
import { Button, confirm, Separator, SimpleTooltip, Spin, StatusBadge } from '@vtsuru/ui'
import { Code2, ExternalLink, History, Palette, Redo2, Rocket, Save, Undo2 } from 'lucide-react'
import { useState } from 'react'

import { BlockInspector } from './BlockInspector'
import { BlockSidebar } from './BlockSidebar'
import { BuilderPreviewCanvas } from './BuilderPreviewCanvas'
import { MonacoCodeModal, type MonacoModalConfig } from './MonacoCodeModal'
import { ThemeDrawer } from './ThemeDrawer'
import { useUserPageBuilder } from './useUserPageBuilder'

export default function UserPageBuilderPage() {
  const builder = useUserPageBuilder()
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false)
  const [codeModal, setCodeModal] = useState<MonacoModalConfig | null>(null)

  if (builder.isLoading) {
    return (
      <div className="h-full w-full flex-center">
        <Spin label="正在加载个人主页可视化构建器..." />
      </div>
    )
  }

  const openCustomPageCode = () => {
    const custom = normalizeCustomTsxProps(builder.activePage.custom)
    setCodeModal({
      mode: 'tsx',
      title: `自定义页面代码：${builder.activePage.title || builder.activePageKey}`,
      tsxSource: custom.tsxSource,
      cssSource: custom.cssSource ?? '',
      onSave: ({ tsxSource, cssSource }) => {
        builder.updateActivePage((page) => {
          page.mode = 'custom'
          page.custom = {
            ...normalizeCustomTsxProps(page.custom),
            tsxSource,
            cssSource,
          }
        }, '更新页面 TSX 代码')
      },
    })
  }

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-background text-foreground">
      {/* 顶部工具栏 */}
      <header className="h-12 shrink-0 border-b border-border bg-card px-3 flex-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <SimpleTooltip content="撤销 (Ctrl+Z)">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={!builder.canUndo}
              onClick={builder.undo}
              aria-label="撤销"
            >
              <Undo2 className="size-4" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="重做 (Ctrl+Shift+Z)">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={!builder.canRedo}
              onClick={builder.redo}
              aria-label="重做"
            >
              <Redo2 className="size-4" />
            </Button>
          </SimpleTooltip>

          <Separator
            orientation="vertical"
            className="h-4 mx-1"
          />

          <Button
            variant="outline"
            onClick={() => setThemeDrawerOpen(true)}
          >
            <Palette className="size-3.5" />
            <span>模板与主题</span>
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              setCodeModal({
                mode: 'global-css',
                title: '全局自定义 CSS（上限 64 KiB）',
                cssSource: builder.settings.customCss ?? '',
                onSave: builder.updateCustomCss,
              })
            }
          >
            <Code2 className="size-3.5" />
            <span className="hidden sm:inline">全局 CSS</span>
          </Button>

          <Separator
            orientation="vertical"
            className="h-4 mx-1 hidden md:block"
          />
          <StatusBadge
            tone={builder.isDirty ? 'warning' : 'success'}
            className="hidden md:inline-flex"
          >
            {builder.isDirty ? '有未保存更改' : '已同步'}
          </StatusBadge>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <SimpleTooltip content="生成 60 秒一次性草稿预览 token 并在新标签页打开">
            <Button
              variant="outline"
              onClick={builder.openDraftPreview}
            >
              <ExternalLink className="size-3.5" />
              <span className="hidden md:inline">草稿预览</span>
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="回滚至上一个已发布版本">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={builder.isRollingBack}
              onClick={() => {
                void (async () => {
                  const ok = await confirm({
                    title: '回滚至上一发布版本？',
                    description: '当前草稿将被上一发布版本覆盖，建议确认后再执行。',
                    confirmText: '确认回滚',
                    destructive: true,
                  })
                  if (ok) await builder.rollback()
                })()
              }}
              aria-label="回滚版本"
            >
              <History className="size-4" />
            </Button>
          </SimpleTooltip>
          <Button
            variant="outline"
            disabled={builder.isSaving}
            onClick={() => void builder.saveDraft()}
          >
            <Save className="size-3.5" />
            <span>{builder.isSaving ? '保存中...' : '保存草稿'}</span>
          </Button>
          <Button
            variant="brand"
            disabled={builder.isPublishing}
            onClick={() => void builder.publish()}
          >
            <Rocket className="size-3.5" />
            <span>{builder.isPublishing ? '发布中...' : '发布上线'}</span>
          </Button>
        </div>
      </header>

      {/* 三栏构建区 */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <BlockSidebar
          settings={builder.settings}
          activePageKey={builder.activePageKey}
          activePage={builder.activePage}
          blocks={builder.blocks}
          selectedBlockId={builder.selectedBlockId}
          onSelectPage={builder.selectPage}
          onAddSubPage={builder.addSubPage}
          onDeleteSubPage={builder.deleteSubPage}
          onSelectBlock={builder.setSelectedBlockId}
          onAddBlock={builder.addBlock}
          onDuplicateBlock={builder.duplicateBlock}
          onToggleBlockHidden={builder.toggleBlockHidden}
          onDeleteBlock={builder.deleteBlock}
          onReorderBlocks={builder.reorderBlocks}
        />

        <BuilderPreviewCanvas
          settings={builder.settings}
          activePage={builder.activePage}
          blocks={builder.blocks}
          selectedBlockId={builder.selectedBlockId}
          onSelectBlock={builder.setSelectedBlockId}
          onOpenDraftPreview={builder.openDraftPreview}
          onOpenCustomPageCode={openCustomPageCode}
        />

        <BlockInspector
          activePageKey={builder.activePageKey}
          activePage={builder.activePage}
          selectedBlock={builder.selectedBlock}
          onUpdateActivePage={builder.updateActivePage}
          onUpdateBlock={builder.updateBlock}
          onDeleteBlock={builder.deleteBlock}
          onOpenCustomPageCode={openCustomPageCode}
          onOpenCustomBlockCode={(block) => {
            const custom = normalizeCustomTsxProps(block.props)
            setCodeModal({
              mode: 'tsx',
              title: '编辑自定义 TSX 区块',
              tsxSource: custom.tsxSource,
              cssSource: custom.cssSource ?? '',
              onSave: ({ tsxSource, cssSource }) => {
                builder.updateBlock(
                  block.id,
                  (draft) => {
                    draft.props.tsxSource = tsxSource
                    draft.props.cssSource = cssSource
                  },
                  '更新自定义 TSX 区块',
                )
              },
            })
          }}
        />
      </div>

      {/* 7 套整站模板与主题抽屉 */}
      <ThemeDrawer
        open={themeDrawerOpen}
        onOpenChange={setThemeDrawerOpen}
        settings={builder.settings}
        onSelectTemplate={builder.updateSiteTemplate}
        onUpdateTheme={builder.updateTheme}
        onUpdateBackground={builder.updateBackground}
      />

      {/* 按需动态加载 Monaco 代码编辑器弹窗 */}
      <MonacoCodeModal
        config={codeModal}
        onClose={() => setCodeModal(null)}
      />
    </div>
  )
}
