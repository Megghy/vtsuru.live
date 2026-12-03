import { buildSceneCompositionPlan, type VtsuruWidgetLayer } from '@vtsuru/scene-core/obs-scene'
import {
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
  Switch,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import {
  Download,
  Grid3x3,
  Hand,
  Link2,
  Magnet,
  Maximize2,
  MousePointer2,
  Redo2,
  Rocket,
  RotateCcw,
  Save,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { ObsCompositionModal, type ObsSetupTab } from './ObsCompositionModal'
import { useObsLocalBridge } from './obsWebsocketBridge'
import { SceneCanvas } from './SceneCanvas'
import { SceneInspector } from './SceneInspector'
import { SceneSidebar } from './SceneSidebar'
import { useObsSceneEditor } from './useObsSceneEditor'
import { WidgetConfigDrawer } from './WidgetConfigDrawer'

export default function ObsSceneEditorPage() {
  const { account } = useAccount()
  const editor = useObsSceneEditor()
  const obsBridge = useObsLocalBridge()
  const fitZoomRef = useRef(0.55)

  const [obsSetupTab, setObsSetupTab] = useState<ObsSetupTab | null>(null)
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [renameProjectOpen, setRenameProjectOpen] = useState(false)
  const [renameProjectName, setRenameProjectName] = useState('')
  const [jsonDialogOpen, setJsonDialogOpen] = useState(false)
  const [jsonDraft, setJsonDraft] = useState('')
  const [widgetDrawerLayerId, setWidgetDrawerLayerId] = useState<string | null>(null)

  const plan = useMemo(() => buildSceneCompositionPlan(editor.doc), [editor.doc])

  if (editor.isLoading) {
    return (
      <div className="h-full w-full flex-center">
        <Spin label="正在加载 OBS 场景编辑器..." />
      </div>
    )
  }

  const shareKey = editor.currentProject?.shareKey ?? 'demo-stage-01'
  const widgetDrawerLayerRaw = widgetDrawerLayerId
    ? editor.doc.layers[widgetDrawerLayerId]
    : undefined
  const widgetDrawerLayer: VtsuruWidgetLayer | null =
    widgetDrawerLayerRaw?.type === 'vtsuru-widget' ? widgetDrawerLayerRaw : null

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-background text-foreground">
      {/* 顶部工具栏 */}
      <header className="h-12 shrink-0 border-b border-border bg-card px-3 flex-between gap-2 overflow-x-auto scrollbar-thin">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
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

          <ToggleGroup
            value={[editor.interactionMode]}
            onValueChange={(vals) => {
              const mode = vals[0]
              if (mode === 'select' || mode === 'interact') {
                editor.setInteractionMode(mode)
              }
            }}
          >
            <SimpleTooltip content="编辑模式：拖拽、缩放、框选图层">
              <ToggleGroupItem
                value="select"
                aria-label="编辑模式"
              >
                <MousePointer2 className="size-3.5" />
                <span>编辑</span>
              </ToggleGroupItem>
            </SimpleTooltip>
            <SimpleTooltip content="交互模式：点击穿透到组件内部">
              <ToggleGroupItem
                value="interact"
                aria-label="交互模式"
              >
                <Hand className="size-3.5" />
                <span>交互</span>
              </ToggleGroupItem>
            </SimpleTooltip>
          </ToggleGroup>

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
              onClick={() => editor.setZoom((z) => Math.max(0.1, Number((z - 0.1).toFixed(2))))}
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
              onClick={() => editor.setZoom((z) => Math.min(4, Number((z + 0.1).toFixed(2))))}
              aria-label="放大"
            >
              <ZoomIn className="size-4" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="自适应居中画布">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                editor.setZoom(fitZoomRef.current)
                editor.setPanX(0)
                editor.setPanY(0)
              }}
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
            {editor.isSaving ? '自动保存中...' : editor.isDirty ? '有未保存更改' : '已同步'}
          </StatusBadge>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <SimpleTooltip content="导入 / 导出场景 JSON">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="导入导出 JSON"
              onClick={() => {
                setJsonDraft(editor.exportDocumentJson())
                setJsonDialogOpen(true)
              }}
            >
              <Download className="size-4" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="还原至上次发布版本">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="还原草稿"
              onClick={editor.revertDraft}
            >
              <RotateCcw className="size-4" />
            </Button>
          </SimpleTooltip>

          <Button
            variant={obsBridge.hasBridge ? 'secondary' : 'outline'}
            onClick={() => setObsSetupTab('layout')}
          >
            <Link2 className={`size-3.5 ${obsBridge.hasBridge ? 'text-emerald-500' : ''}`} />
            <span>OBS 槽位输出 ({plan.slots.length})</span>
          </Button>

          <SimpleTooltip content="开启后每次修改将自动发布并刷新 OBS 浏览器源">
            <div className="hidden xl:flex items-center gap-1.5 px-1.5 text-xs text-muted-foreground">
              <Switch
                size="sm"
                checked={editor.autoLivePublish}
                onCheckedChange={editor.setAutoLivePublish}
              />
              <span>实时同步</span>
            </div>
          </SimpleTooltip>

          <Button
            variant="outline"
            disabled={editor.isSaving}
            onClick={() => void editor.saveDraft(false)}
          >
            <Save className="size-3.5" />
            <span>{editor.isSaving ? '保存中...' : '保存草稿'}</span>
          </Button>
          <Button
            variant="brand"
            disabled={editor.isPublishing}
            onClick={() => void editor.publishProject(false)}
          >
            <Rocket className="size-3.5" />
            <span>
              {editor.isPublishing
                ? '发布中...'
                : editor.hasUnpublishedChanges
                  ? '发布上线'
                  : `已发布 v${editor.currentProject?.publishedVersion ?? 0}`}
            </span>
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
          editingGroupId={editor.editingGroupId}
          onSelectProject={(id) => void editor.selectProject(id)}
          onOpenNewProject={() => {
            setNewProjectName('')
            setNewProjectOpen(true)
          }}
          onOpenRenameProject={() => {
            setRenameProjectName(editor.currentProject?.name ?? '')
            setRenameProjectOpen(true)
          }}
          onDeleteProject={(id) => void editor.deleteProject(id)}
          onRotateKey={() => void editor.rotateShareKey()}
          onSwitchScene={editor.switchScene}
          onAddScene={editor.addScene}
          onDuplicateScene={editor.duplicateScene}
          onDeleteScene={editor.deleteScene}
          onSelectLayerFromTree={editor.selectLayerFromTree}
          onAddLayer={editor.addLayer}
          onEnterGroup={(groupId) => editor.enterGroupEdit(groupId)}
          onToggleGroupCollapsed={(groupId) =>
            editor.updateLayer(
              groupId,
              (d) => {
                if (d.type === 'group') d.group.collapsed = !d.group.collapsed
              },
              '折叠/展开分组',
            )
          }
          onUngroupLayer={editor.ungroupLayer}
          onMoveOutOfGroup={editor.moveLayerOutOfGroup}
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
          onReorderGroupChildren={editor.reorderGroupChildren}
          onMoveLayerToContainer={editor.moveLayerToContainer}
        />

        <SceneCanvas
          ownerUserId={editor.currentProject?.ownerUserId ?? account?.id}
          store={editor.store}
          doc={editor.doc}
          selectedLayerIds={editor.selectedLayerIds}
          editingGroupId={editor.editingGroupId}
          interactionMode={editor.interactionMode}
          canGroupSelected={editor.canGroupSelected}
          zoom={editor.zoom}
          panX={editor.panX}
          panY={editor.panY}
          showGrid={editor.showGrid}
          snapEnabled={editor.snapEnabled}
          lockAspect={editor.lockAspect}
          onSelectLayers={editor.setSelectedLayerIds}
          onSetEditingGroupId={editor.setEditingGroupId}
          onSetEditingScope={editor.setEditingScope}
          onSetZoom={editor.setZoom}
          onSetPan={(x, y) => {
            editor.setPanX(x)
            editor.setPanY(y)
          }}
          onCommitDocPatch={editor.commitDoc}
          onCreateEmptyGroup={() => editor.addEmptyGroup()}
          onGroupSelected={() => editor.groupSelectedLayers()}
          onUngroup={editor.ungroupLayer}
          onEnterGroup={editor.enterGroupEdit}
          onExitGroup={editor.exitGroupEdit}
          onFitGroupBounds={editor.fitGroupBounds}
          onMoveOutOfGroup={editor.moveLayerOutOfGroup}
          onMoveIntoGroup={editor.moveLayersIntoGroup}
          onMoveZOrder={editor.moveLayerZOrder}
          onToggleLock={(layerId) =>
            editor.updateLayer(layerId, (d) => {
              d.locked = !d.locked
            })
          }
          onHideLayer={(layerId) =>
            editor.updateLayer(layerId, (d) => {
              d.visible = false
            })
          }
          onDuplicateLayer={editor.duplicateLayer}
          onDeleteSelected={() => editor.deleteLayers(editor.selectedLayerIds)}
          onFitZoomComputed={(fit) => {
            fitZoomRef.current = fit
          }}
        />

        <SceneInspector
          doc={editor.doc}
          selectedLayerIds={editor.selectedLayerIds}
          selectedParentGroup={editor.selectedParentGroup}
          canGroupSelected={editor.canGroupSelected}
          lockAspect={editor.lockAspect}
          obsBridge={obsBridge}
          onToggleLockAspect={editor.setLockAspect}
          onUpdateLayer={editor.updateLayer}
          onDeleteSelected={() => editor.deleteLayers(editor.selectedLayerIds)}
          onGroupSelected={() => editor.groupSelectedLayers()}
          onAlignSelected={editor.alignSelectedLayers}
          onSelectLayers={editor.setSelectedLayerIds}
          onSetEditingGroupId={editor.setEditingGroupId}
          onMoveOutOfGroup={editor.moveLayerOutOfGroup}
          onMoveLayerScope={editor.moveLayerScope}
          onEnterGroup={(groupId) => editor.enterGroupEdit(groupId)}
          onFitGroupBounds={editor.fitGroupBounds}
          onSetWidgetConfigMode={editor.setWidgetConfigMode}
          onOpenWidgetConfig={(layerId) => setWidgetDrawerLayerId(layerId)}
          onOpenObsLink={() => setObsSetupTab('connection')}
          onOpenCaptureGuide={() => setObsSetupTab('capture')}
          onUpdateCanvas={editor.updateCanvas}
          onUpdateActiveSceneMeta={editor.updateActiveSceneMeta}
        />
      </div>

      {/* OBS 合成槽位与 WebSocket 桥接弹窗 */}
      <ObsCompositionModal
        tab={obsSetupTab}
        onTabChange={setObsSetupTab}
        doc={editor.doc}
        shareKey={shareKey}
        projectName={editor.currentProject?.name ?? 'OBS 场景'}
        rawAuthToken={account?.token}
        obsBridge={obsBridge}
        hasPublished={Boolean(editor.currentProject?.hasPublished)}
        hasUnpublishedChanges={editor.hasUnpublishedChanges}
        publishing={editor.isPublishing}
        onPublish={() => void editor.publishProject(false)}
      />

      {/* 互动小组件详细配置抽屉 */}
      <WidgetConfigDrawer
        open={Boolean(widgetDrawerLayer)}
        layer={widgetDrawerLayer}
        ownerUserId={editor.currentProject?.ownerUserId ?? account?.id}
        onOpenChange={(open) => {
          if (!open) setWidgetDrawerLayerId(null)
        }}
      />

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

      {/* 重命名项目弹窗 */}
      <Dialog
        open={renameProjectOpen}
        onOpenChange={setRenameProjectOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>重命名场景项目</DialogTitle>
            <DialogDescription>修改当前场景项目名称并同步保存到服务端。</DialogDescription>
          </DialogHeader>
          <FormField
            label="项目名称"
            required
          >
            <Input
              value={renameProjectName}
              placeholder="输入新的项目名称"
              onChange={(e) => setRenameProjectName(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRenameProjectOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={() => {
                if (editor.currentProject) {
                  void editor.renameProject(editor.currentProject.id, renameProjectName)
                }
                setRenameProjectOpen(false)
              }}
            >
              确认修改
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* JSON 导入导出弹窗 */}
      <Dialog
        open={jsonDialogOpen}
        onOpenChange={setJsonDialogOpen}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>场景 JSON 导入 / 导出</DialogTitle>
            <DialogDescription>
              可备份或跨项目迁移场景布局 JSON；应用导入后会写入编辑历史栈。
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={14}
            className="font-mono text-xs leading-relaxed"
            value={jsonDraft}
            onChange={(e) => setJsonDraft(e.target.value)}
          />
          <DialogFooter>
            <CopyButton
              text={jsonDraft}
              label="复制 JSON"
              toastMessage="已复制场景 JSON"
            />
            <Button
              variant="outline"
              onClick={() => setJsonDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={() => {
                try {
                  editor.importDocumentJson(jsonDraft)
                  setJsonDialogOpen(false)
                  toast.success('已导入场景 JSON')
                } catch (err) {
                  toast.error(
                    err instanceof Error ? `JSON 解析失败: ${err.message}` : '无效的 JSON',
                  )
                }
              }}
            >
              <Upload className="size-3.5" />
              <span>应用导入</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
