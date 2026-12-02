import { buildObsScenePlayerUrl, buildSceneCompositionPlan } from '@vtsuru/scene-core/obs-scene'
import {
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Separator,
  SimpleTooltip,
  Spin,
  StatusBadge,
} from '@vtsuru/ui'
import {
  ExternalLink,
  Grid3x3,
  Link2,
  Magnet,
  Maximize2,
  Redo2,
  Rocket,
  Save,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { SceneCanvas } from './SceneCanvas'
import { SceneInspector } from './SceneInspector'
import { SceneSidebar } from './SceneSidebar'
import { useObsSceneEditor } from './useObsSceneEditor'

export default function ObsSceneEditorPage() {
  const { account } = useAccount()
  const editor = useObsSceneEditor()
  const fitZoomRef = useRef(0.55)
  const [slotsModalOpen, setSlotsModalOpen] = useState(false)
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')

  const plan = useMemo(() => buildSceneCompositionPlan(editor.doc), [editor.doc])

  if (editor.isLoading) {
    return (
      <div className="h-full w-full flex-center">
        <Spin label="正在加载 OBS 场景编辑器..." />
      </div>
    )
  }

  const shareKey = editor.currentProject?.shareKey ?? 'demo-stage-01'
  const authToken = account?.token

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-background text-foreground">
      {/* 顶部工具栏 */}
      <header className="h-12 shrink-0 border-b border-border bg-card px-3 flex-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <SimpleTooltip content="撤销 (Ctrl+Z)">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={!editor.canUndo}
              onClick={editor.undo}
              aria-label="撤销"
            >
              <Undo2 className="size-4" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="重做 (Ctrl+Shift+Z)">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={!editor.canRedo}
              onClick={editor.redo}
              aria-label="重做"
            >
              <Redo2 className="size-4" />
            </Button>
          </SimpleTooltip>

          <Separator
            orientation="vertical"
            className="h-4 mx-1"
          />

          <SimpleTooltip content={editor.showGrid ? '隐藏画布网格' : '显示画布网格'}>
            <Button
              variant={editor.showGrid ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={() => editor.setShowGrid((v) => !v)}
              aria-label="切换网格"
            >
              <Grid3x3 className="size-4" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={editor.snapEnabled ? '关闭辅助线吸附' : '开启辅助线吸附'}>
            <Button
              variant={editor.snapEnabled ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={() => editor.setSnapEnabled((v) => !v)}
              aria-label="切换吸附"
            >
              <Magnet className="size-4" />
            </Button>
          </SimpleTooltip>

          <Separator
            orientation="vertical"
            className="h-4 mx-1"
          />

          <SimpleTooltip content="缩小画布">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => editor.setZoom((z) => Math.max(0.25, Number((z - 0.1).toFixed(2))))}
              aria-label="缩小"
            >
              <ZoomOut className="size-4" />
            </Button>
          </SimpleTooltip>
          <span className="w-12 text-center text-xs tabular-nums text-muted-foreground">
            {Math.round(editor.zoom * 100)}%
          </span>
          <SimpleTooltip content="放大画布">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => editor.setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
              aria-label="放大"
            >
              <ZoomIn className="size-4" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="自适应画布尺寸">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => editor.setZoom(fitZoomRef.current)}
              aria-label="自适应画布"
            >
              <Maximize2 className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <Separator
            orientation="vertical"
            className="h-4 mx-1 hidden md:block"
          />
          <StatusBadge
            tone={editor.isDirty ? 'warning' : 'success'}
            className="hidden md:inline-flex"
          >
            {editor.isDirty ? '有未保存更改' : '已同步'}
          </StatusBadge>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="outline"
            onClick={() => setSlotsModalOpen(true)}
          >
            <Link2 className="size-3.5" />
            <span>OBS 槽位链接 ({plan.slots.length})</span>
          </Button>
          <Button
            variant="outline"
            disabled={editor.isSaving}
            onClick={() => void editor.saveDraft()}
          >
            <Save className="size-3.5" />
            <span>{editor.isSaving ? '保存中...' : '保存草稿'}</span>
          </Button>
          <Button
            variant="brand"
            disabled={editor.isPublishing}
            onClick={() => void editor.publishProject()}
          >
            <Rocket className="size-3.5" />
            <span>{editor.isPublishing ? '发布中...' : '发布上线'}</span>
          </Button>
        </div>
      </header>

      {/* 三栏主工作区 */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <SceneSidebar
          projects={editor.projects}
          currentProject={editor.currentProject}
          doc={editor.doc}
          selectedLayerIds={editor.selectedLayerIds}
          onSelectProject={editor.selectProject}
          onOpenNewProject={() => {
            setNewProjectName('')
            setNewProjectOpen(true)
          }}
          onRotateKey={() => void editor.rotateShareKey()}
          onSwitchScene={editor.switchScene}
          onAddScene={editor.addScene}
          onDuplicateScene={editor.duplicateScene}
          onDeleteScene={editor.deleteScene}
          onSelectLayers={editor.setSelectedLayerIds}
          onAddLayer={editor.addLayer}
          onToggleVisible={(layerId) =>
            editor.updateLayer(layerId, (d) => {
              d.visible = !d.visible
            })
          }
          onToggleLock={(layerId) =>
            editor.updateLayer(layerId, (d) => {
              d.locked = !d.locked
            })
          }
          onDuplicateLayer={editor.duplicateLayer}
          onDeleteLayer={(layerId) => editor.deleteLayers([layerId])}
          onReorderLayers={editor.reorderLayerList}
        />

        <SceneCanvas
          doc={editor.doc}
          selectedLayerIds={editor.selectedLayerIds}
          zoom={editor.zoom}
          showGrid={editor.showGrid}
          snapEnabled={editor.snapEnabled}
          lockAspect={editor.lockAspect}
          onSelectLayers={editor.setSelectedLayerIds}
          onCommitLayerTransform={(layerId, patch) => {
            editor.updateLayer(
              layerId,
              (draft) => {
                if (patch.x !== undefined) draft.x = patch.x
                if (patch.y !== undefined) draft.y = patch.y
                if (patch.width !== undefined) draft.width = patch.width
                if (patch.height !== undefined) draft.height = patch.height
                if (patch.rotation !== undefined) draft.rotation = patch.rotation
              },
              '变换图层',
            )
          }}
          onNudgeSelected={editor.nudgeSelectedLayers}
          onDeleteSelected={() => editor.deleteLayers(editor.selectedLayerIds)}
          onFitZoomComputed={(fit) => {
            fitZoomRef.current = fit
          }}
        />

        <SceneInspector
          doc={editor.doc}
          selectedLayerIds={editor.selectedLayerIds}
          lockAspect={editor.lockAspect}
          onToggleLockAspect={editor.setLockAspect}
          onUpdateLayer={editor.updateLayer}
          onDeleteSelected={() => editor.deleteLayers(editor.selectedLayerIds)}
          onUpdateCanvas={editor.updateCanvas}
          onUpdateActiveSceneMeta={editor.updateActiveSceneMeta}
        />
      </div>

      {/* 多段槽位 URL 弹窗 */}
      <Dialog
        open={slotsModalOpen}
        onOpenChange={setSlotsModalOpen}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>OBS 浏览器源槽位地址</DialogTitle>
            <DialogDescription>
              {plan.mode === 'sliced'
                ? '当前场景包含 OBS 原生源占位，系统已按层级顺序自动切分为多个浏览器源槽位，请按从底到顶顺序添加到 OBS。'
                : '当前场景不含 OBS 原生源占位，仅需添加一个全量浏览器源即可。'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 max-h-[60vh] overflow-y-auto scrollbar-thin pr-1">
            {plan.slots.map((slot) => {
              const url = buildObsScenePlayerUrl(shareKey, undefined, authToken, slot.slotParam)
              const isPrimary = slot.key === plan.primaryDriverSlotKey
              return (
                <div
                  key={slot.key}
                  className="rounded-lg border border-border bg-muted/25 p-3 space-y-2"
                >
                  <div className="flex-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-foreground">{slot.label}</span>
                      <Badge variant="outline">slot={slot.slotParam ?? 'main'}</Badge>
                      {isPrimary ? <Badge variant="secondary">主控槽位</Badge> : null}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <CopyButton
                        text={url}
                        label="复制链接"
                        toastMessage={`已复制 ${slot.label} 链接`}
                      />
                      <SimpleTooltip content="在新标签页预览该槽位">
                        <Button
                          variant="outline"
                          size="icon-sm"
                          onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
                          aria-label="打开槽位预览"
                        >
                          <ExternalLink className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </div>
                  <Input
                    readOnly
                    value={url}
                    className="font-mono text-xs"
                  />
                </div>
              )
            })}

            {plan.activeStack.length > 0 ? (
              <div className="rounded-lg border border-border p-3 space-y-1.5">
                <div className="text-xs font-medium text-foreground">
                  当前子场景合成顺序（自底向上）
                </div>
                <div className="space-y-1">
                  {plan.activeStack.map((entry, idx) => (
                    <div
                      key={
                        entry.kind === 'obs-source'
                          ? `obs-${entry.layerId}`
                          : `slot-${entry.slotKey}-${idx}`
                      }
                      className="flex-between text-xs rounded-md bg-muted/40 px-2.5 py-1.5"
                    >
                      <span>
                        {idx + 1}.{' '}
                        {entry.kind === 'obs-source'
                          ? `OBS 原生源：${entry.layer.obsSource.sourceName || entry.layer.name}`
                          : `浏览器槽位：${entry.label}（${entry.layerIds.length} 个图层）`}
                      </span>
                      <Badge variant={entry.kind === 'obs-source' ? 'outline' : 'secondary'}>
                        {entry.kind === 'obs-source' ? 'OBS 源' : entry.slotKey}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>

      {/* 新建场景项目弹窗 */}
      <Dialog
        open={newProjectOpen}
        onOpenChange={setNewProjectOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新建 OBS 场景项目</DialogTitle>
            <DialogDescription>
              创建后会初始化默认双子场景模板，方便快速调整布局。
            </DialogDescription>
          </DialogHeader>
          <FormField
            label="项目名称"
            required
          >
            <Input
              value={newProjectName}
              placeholder="例如：主频道日常直播场景"
              onChange={(e) => setNewProjectName(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setNewProjectOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={() => {
                void editor.createProject(newProjectName)
                setNewProjectOpen(false)
              }}
            >
              创建项目
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
