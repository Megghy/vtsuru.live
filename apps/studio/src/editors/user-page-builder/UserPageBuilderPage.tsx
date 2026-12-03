import { normalizeCustomTsxProps } from '@vtsuru/scene-core/user-page'
import {
  Button,
  confirm,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Separator,
  SimpleTooltip,
  Spin,
  StatusBadge,
  toast,
} from '@vtsuru/ui'
import {
  Code2,
  Download,
  ExternalLink,
  FolderOpen,
  History,
  MoreHorizontal,
  Palette,
  Redo2,
  Rocket,
  Save,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import { useRef, useState } from 'react'

import { BlockInspector } from './BlockInspector'
import { BlockSidebar } from './BlockSidebar'
import { HOME_PAGE_KEY } from './builderPageModel'
import { BuilderPreviewCanvas } from './BuilderPreviewCanvas'
import { LegacyIndexSettings } from './LegacyIndexSettings'
import { MonacoCodeModal, type MonacoModalConfig } from './MonacoCodeModal'
import { ResourcePickerDialog } from './ResourcePickerDialog'
import { ThemeDrawer } from './ThemeDrawer'
import { useLegacyIndexSettings } from './use-legacy-index-settings'
import { useUserPageBuilder } from './useUserPageBuilder'

export default function UserPageBuilderPage() {
  const builder = useUserPageBuilder()
  const isLegacyHome =
    builder.activePageKey === HOME_PAGE_KEY && builder.activePage.mode === 'legacy'
  const legacyIndex = useLegacyIndexSettings(isLegacyHome)
  const [indexNotificationDraft, setIndexNotificationDraft] = useState<string | null>(null)
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false)
  const [resourceDialogOpen, setResourceDialogOpen] = useState(false)
  const [codeModal, setCodeModal] = useState<MonacoModalConfig | null>(null)
  const importInputRef = useRef<HTMLInputElement | null>(null)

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
      assets: custom.assets,
      onSave: ({ tsxSource, cssSource, assets }) => {
        builder.updateActivePage((page) => {
          page.mode = 'custom'
          page.custom = {
            ...normalizeCustomTsxProps(page.custom),
            tsxSource,
            cssSource,
            assets,
          }
        }, '更新页面 TSX 代码')
      },
    })
  }

  const openGlobalCssModal = () => {
    setCodeModal({
      mode: 'global-css',
      title: '全局自定义 CSS（上限 64 KiB）',
      cssSource: builder.settings.customCss ?? '',
      onSave: builder.updateCustomCss,
    })
  }

  const handleImportJsonFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      builder.importSettingsJson(text)
    } catch {
      toast.error('读取导入文件失败')
    }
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
            onClick={openGlobalCssModal}
          >
            <Code2 className="size-3.5" />
            <span className="hidden sm:inline">全局 CSS</span>
          </Button>
          <SimpleTooltip content="打开媒体资源库（管理已上传图片与音频）">
            <Button
              variant="outline"
              onClick={() => setResourceDialogOpen(true)}
            >
              <FolderOpen className="size-3.5" />
              <span className="hidden lg:inline">资源库</span>
            </Button>
          </SimpleTooltip>

          <Separator
            orientation="vertical"
            className="h-4 mx-1 hidden md:block"
          />
          <StatusBadge
            tone={builder.isDirty ? 'warning' : 'success'}
            className="hidden md:inline-flex"
          >
            {builder.isDirty ? '有未保存更改' : '云端已同步'}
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

          <DropdownMenu>
            <SimpleTooltip content="更多操作：导入/导出配置、清空草稿、回滚版本">
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="更多操作"
                  />
                }
              >
                <MoreHorizontal className="size-4" />
              </DropdownMenuTrigger>
            </SimpleTooltip>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={builder.exportSettingsJson}>
                <Download className="size-3.5 mr-2" />
                导出配置 JSON
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => importInputRef.current?.click()}>
                <Upload className="size-3.5 mr-2" />
                导入配置 JSON
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!builder.hasServerDraft || builder.isClearingDraft}
                onClick={() => {
                  void (async () => {
                    const ok = await confirm({
                      title: '放弃并清空云端草稿？',
                      description: '将删除尚未发布的草稿并恢复至当前已发布版本。',
                      confirmText: '清空草稿',
                      destructive: true,
                    })
                    if (ok) await builder.clearDraft()
                  })()
                }}
              >
                <Trash2 className="size-3.5 mr-2" />
                放弃云端草稿
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!builder.rollbackAvailable || builder.isRollingBack}
                onClick={() => {
                  void (async () => {
                    const ok = await confirm({
                      title: '回滚至上一发布版本？',
                      description: '当前页面配置将被上一发布版本覆盖并重新拉取云端状态。',
                      confirmText: '确认回滚',
                      destructive: true,
                    })
                    if (ok) await builder.rollback()
                  })()
                }}
              >
                <History className="size-3.5 mr-2" />
                回滚至上一发布版本
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleImportJsonFile(e)}
          />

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
          onMoveBlockTo={builder.moveBlockTo}
          onUngroupLayout={builder.ungroupLayoutBlock}
        />

        <BuilderPreviewCanvas
          settings={builder.settings}
          activePageKey={builder.activePageKey}
          activePage={builder.activePage}
          blocks={builder.blocks}
          selectedBlockId={builder.selectedBlockId}
          onSelectPage={builder.selectPage}
          onSelectBlock={builder.setSelectedBlockId}
          onOpenDraftPreview={builder.openDraftPreview}
          classicIndex={
            isLegacyHome
              ? {
                  notification: indexNotificationDraft ?? legacyIndex.settings.notification ?? '',
                  links: legacyIndex.settings.links,
                  linkOrder: legacyIndex.settings.linkOrder,
                  videos: legacyIndex.videos.map(({ id, ...video }) => ({ bvid: id, ...video })),
                }
              : undefined
          }
          onOpenCustomPageCode={openCustomPageCode}
        />

        <BlockInspector
          settings={builder.settings}
          activePageKey={builder.activePageKey}
          activePage={builder.activePage}
          blocks={builder.blocks}
          selectedBlock={builder.selectedBlock}
          legacyIndexSettings={
            isLegacyHome ? (
              <LegacyIndexSettings
                controls={legacyIndex}
                notificationDraft={indexNotificationDraft}
                setNotificationDraft={setIndexNotificationDraft}
              />
            ) : undefined
          }
          configBytes={builder.configBytes}
          maxConfigBytes={builder.maxConfigBytes}
          onUpdateActivePage={builder.updateActivePage}
          onRenameSubPage={builder.renameSubPage}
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
              assets: custom.assets,
              onSave: ({ tsxSource, cssSource, assets }) => {
                builder.updateBlock(
                  block.id,
                  (draft) => {
                    draft.props.tsxSource = tsxSource
                    draft.props.cssSource = cssSource
                    draft.props.assets = assets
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
        activePageKey={builder.activePageKey}
        activePage={builder.activePage}
        onSelectTemplate={builder.updateSiteTemplate}
        onUpdateTheme={builder.updateTheme}
        onUpdateBackground={builder.updateBackground}
        onClearAppearanceScope={builder.clearAppearanceScope}
        onOpenGlobalCssModal={openGlobalCssModal}
      />

      {/* 媒体资源库弹窗 */}
      <ResourcePickerDialog
        open={resourceDialogOpen}
        onOpenChange={setResourceDialogOpen}
        title="站点媒体资源管理"
        onSelect={(file) => {
          toast.info(`已选择资源「${file.name || file.id}」，请在具体区块中点选使用`)
        }}
      />

      {/* 按需动态加载 Monaco 代码编辑器弹窗 */}
      <MonacoCodeModal
        config={codeModal}
        onClose={() => setCodeModal(null)}
      />

      {/* 本地 IndexedDB 草稿与云端最新版本冲突解决弹窗 */}
      <Dialog open={Boolean(builder.conflictState)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>检测到本地草稿与云端版本存在冲突</DialogTitle>
            <DialogDescription>
              云端主页配置已在其他设备或会话更新，而当前浏览器 IndexedDB
              中保留着未提交的本地修改。请选择要保留的版本：
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs space-y-1 text-muted-foreground">
            <div>
              本地草稿保存时间：
              {builder.conflictState?.localDraft.savedAt
                ? new Date(builder.conflictState.localDraft.savedAt).toLocaleString()
                : '未知'}
            </div>
            <div>
              云端基线来源：
              {builder.conflictState?.remoteSource === 'published' ? '已发布线上版' : '云端草稿'}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => void builder.acceptRemoteLatest()}
            >
              使用云端最新版本
            </Button>
            <Button
              variant="brand"
              onClick={() => void builder.overrideWithLocalDraft()}
            >
              保留本地草稿覆盖
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
