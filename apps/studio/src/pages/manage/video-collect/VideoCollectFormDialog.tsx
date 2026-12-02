import { useQuery } from '@tanstack/react-query'
import {
  DuplicateVideoPolicy,
  type RequestVideoTable,
  type ResponseBiliVideoZone,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  NumberField,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Spin,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Check, ChevronDown, ChevronUp, Filter, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  fetchVideoCollectPartitions,
  formatDurationLimitText,
  formatForDatetimeLocal,
  normalizeTimestamp,
  parseDatetimeLocal,
} from './utils'

interface VideoCollectFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  initialValue?: Partial<RequestVideoTable>
  loading?: boolean
  isDemoMode?: boolean
  onSubmit: (model: RequestVideoTable) => void | Promise<void>
}

function createInitialModel(value?: Partial<RequestVideoTable>): RequestVideoTable {
  const now = Date.now()
  return {
    id: value?.id,
    name: value?.name ?? '',
    description: value?.description ?? '',
    startAt: value?.startAt ? normalizeTimestamp(value.startAt) : now,
    endAt: value?.endAt ? normalizeTimestamp(value.endAt) : now + 7 * 24 * 60 * 60 * 1000,
    maxVideoCount: value?.maxVideoCount ?? 50,
    minVideoDuration: value?.minVideoDuration ?? 0,
    maxVideoDuration: value?.maxVideoDuration ?? 0,
    allowedPartitions: [...(value?.allowedPartitions ?? [])],
    allowUnregisteredUser: value?.allowUnregisteredUser ?? true,
    maxVideoPerUser: value?.maxVideoPerUser ?? 0,
    requireDescription: value?.requireDescription ?? false,
    duplicatePolicy: value?.duplicatePolicy ?? DuplicateVideoPolicy.MergeRecommendations,
  }
}

function VideoCollectFormBody({
  title,
  initialValue,
  loading,
  isDemoMode,
  onCancel,
  onSubmit,
}: {
  title: string
  initialValue?: Partial<RequestVideoTable>
  loading: boolean
  isDemoMode: boolean
  onCancel: () => void
  onSubmit: (model: RequestVideoTable) => void | Promise<void>
}) {
  const [model, setModel] = useState<RequestVideoTable>(() => createInitialModel(initialValue))
  const [startDateStr, setStartDateStr] = useState(() =>
    formatForDatetimeLocal(createInitialModel(initialValue).startAt),
  )
  const [endDateStr, setEndDateStr] = useState(() =>
    formatForDatetimeLocal(createInitialModel(initialValue).endAt),
  )
  const [showAdvanced, setShowAdvanced] = useState(() =>
    Boolean(
      initialValue?.minVideoDuration ||
      initialValue?.maxVideoDuration ||
      initialValue?.allowedPartitions?.length ||
      initialValue?.maxVideoPerUser ||
      initialValue?.requireDescription ||
      (initialValue?.duplicatePolicy !== undefined &&
        initialValue.duplicatePolicy !== DuplicateVideoPolicy.MergeRecommendations),
    ),
  )
  const [partitionPopoverOpen, setPartitionPopoverOpen] = useState(false)
  const [partitionSearch, setPartitionSearch] = useState('')

  const partitionsQuery = useQuery<ResponseBiliVideoZone[]>({
    queryKey: ['video-collect', 'partitions', isDemoMode],
    queryFn: () => fetchVideoCollectPartitions(isDemoMode),
    staleTime: Infinity,
  })

  const partitionZones = useMemo(() => partitionsQuery.data ?? [], [partitionsQuery.data])
  const loadingPartitions = partitionsQuery.isPending
  const isEditMode = Boolean(initialValue?.id)
  const allowedPartitions = model.allowedPartitions ?? []

  const filteredZones = useMemo(() => {
    const q = partitionSearch.trim().toLowerCase()
    if (!q) return partitionZones
    return partitionZones
      .map((zone) => {
        const mainHit = zone.name.toLowerCase().includes(q)
        const subs = mainHit
          ? zone.subs
          : zone.subs.filter((sub) => sub.name.toLowerCase().includes(q))
        if (!mainHit && subs.length === 0) return null
        return { ...zone, subs }
      })
      .filter((z): z is ResponseBiliVideoZone => z !== null)
  }, [partitionSearch, partitionZones])

  const togglePartition = (name: string) => {
    setModel((prev) => {
      const list = prev.allowedPartitions ?? []
      if (list.includes(name)) {
        return { ...prev, allowedPartitions: list.filter((p) => p !== name) }
      }
      if (list.length >= 20) {
        toast.warning('最多选择 20 个允许分区')
        return prev
      }
      return { ...prev, allowedPartitions: [...list, name] }
    })
  }

  const removePartition = (name: string) => {
    setModel((prev) => ({
      ...prev,
      allowedPartitions: (prev.allowedPartitions ?? []).filter((p) => p !== name),
    }))
  }

  const handleSubmit = () => {
    const name = model.name.trim()
    if (!name) {
      toast.warning('请输入征集名称')
      return
    }
    if (name.length > 30) {
      toast.warning('征集名称不能超过 30 个字符')
      return
    }
    const desc = (model.description ?? '').trim()
    if (desc.length > 300) {
      toast.warning('征集说明不能超过 300 个字符')
      return
    }

    const startAt = parseDatetimeLocal(startDateStr)
    const endAt = parseDatetimeLocal(endDateStr)
    if (endAt <= startAt) {
      toast.warning('截止时间必须晚于开放时间')
      return
    }
    if (!isEditMode && endAt < Date.now() + 60 * 60 * 1000) {
      toast.warning('新建征集的截止时间至少需要在当前时间 1 小时后')
      return
    }

    const maxCount = Number(model.maxVideoCount)
    if (!Number.isFinite(maxCount) || maxCount < 1 || maxCount > 10000) {
      toast.warning('最大视频数需要在 1 到 10000 之间')
      return
    }

    const minDur = Number(model.minVideoDuration || 0)
    const maxDur = Number(model.maxVideoDuration || 0)
    if (minDur < 0 || minDur > 86400 || maxDur < 0 || maxDur > 86400) {
      toast.warning('视频时长范围需要在 0 到 86400 秒之间')
      return
    }
    if (minDur > 0 && maxDur > 0 && minDur > maxDur) {
      toast.warning('最短时长不能大于最长时长')
      return
    }

    const maxPerUser = Number(model.maxVideoPerUser || 0)
    if (maxPerUser < 0 || maxPerUser > 100) {
      toast.warning('每人最多推荐数量需要在 0 到 100 之间')
      return
    }

    void onSubmit({
      ...model,
      name,
      description: desc,
      startAt,
      endAt,
      maxVideoCount: maxCount,
      minVideoDuration: minDur,
      maxVideoDuration: maxDur,
      maxVideoPerUser: maxPerUser,
      allowedPartitions: [...allowedPartitions],
    })
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>配置视频征集的主题、开放时间、名额与投稿过滤规则</DialogDescription>
      </DialogHeader>

      <div className="space-y-4 py-1">
        <FormField
          label="征集名称"
          extra={`${model.name.length}/30`}
          required
        >
          <Input
            value={model.name}
            onChange={(e) => setModel((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="例如：三周年回顾视频征集"
            maxLength={30}
          />
        </FormField>

        <FormField
          label="征集说明"
          extra={`${(model.description ?? '').length}/300`}
        >
          <Textarea
            value={model.description ?? ''}
            onChange={(e) => setModel((prev) => ({ ...prev, description: e.target.value }))}
            rows={2}
            placeholder="填写主题、投稿要求或注意事项（选填）"
            maxLength={300}
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            label="开放时间"
            className="min-w-0"
          >
            <Input
              type="datetime-local"
              value={startDateStr}
              onChange={(e) => setStartDateStr(e.target.value)}
            />
          </FormField>
          <FormField
            label="截止时间"
            description={isEditMode ? undefined : '至少晚于当前时间 1 小时'}
            className="min-w-0"
          >
            <Input
              type="datetime-local"
              value={endDateStr}
              onChange={(e) => setEndDateStr(e.target.value)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <FormField
            label="最大征集视频数"
            className="min-w-0"
          >
            <NumberField
              value={model.maxVideoCount}
              onValueChange={(val) => setModel((prev) => ({ ...prev, maxVideoCount: val ?? 1 }))}
              min={1}
              max={10000}
            />
          </FormField>

          <SettingRow
            variant="compact"
            title="允许游客投稿"
            description="未绑定 B 站也可提交"
          >
            <Switch
              checked={model.allowUnregisteredUser}
              onCheckedChange={(checked) =>
                setModel((prev) => ({ ...prev, allowUnregisteredUser: checked }))
              }
            />
          </SettingRow>
        </div>

        <div className="border border-border rounded-lg overflow-hidden">
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-between px-3 bg-muted/30 rounded-none font-semibold"
            onClick={() => setShowAdvanced((v) => !v)}
          >
            <span className="flex items-center gap-1.5">
              <Filter className="size-3.5 text-brand" />
              <span>高级过滤与投稿限制</span>
            </span>
            {showAdvanced ? (
              <ChevronUp className="size-3.5 text-muted-foreground" />
            ) : (
              <ChevronDown className="size-3.5 text-muted-foreground" />
            )}
          </Button>

          {showAdvanced ? (
            <div className="p-3 space-y-3 bg-card border-t border-border">
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  label="最短时长 (秒)"
                  extra={
                    model.minVideoDuration > 0
                      ? formatDurationLimitText(model.minVideoDuration)
                      : '不限'
                  }
                  className="min-w-0"
                >
                  <NumberField
                    value={model.minVideoDuration}
                    onValueChange={(val) =>
                      setModel((prev) => ({ ...prev, minVideoDuration: val ?? 0 }))
                    }
                    min={0}
                    max={86400}
                    showButtons={false}
                  />
                </FormField>
                <FormField
                  label="最长时长 (秒)"
                  extra={
                    model.maxVideoDuration > 0
                      ? formatDurationLimitText(model.maxVideoDuration)
                      : '不限'
                  }
                  className="min-w-0"
                >
                  <NumberField
                    value={model.maxVideoDuration}
                    onValueChange={(val) =>
                      setModel((prev) => ({ ...prev, maxVideoDuration: val ?? 0 }))
                    }
                    min={0}
                    max={86400}
                    showButtons={false}
                  />
                </FormField>
              </div>

              <FormField
                label="允许分区白名单"
                extra={
                  allowedPartitions.length > 0 ? `已选 ${allowedPartitions.length}/20` : '不限制'
                }
                description="选择主分区将自动放行其下全部子分区"
              >
                <Popover
                  open={partitionPopoverOpen}
                  onOpenChange={setPartitionPopoverOpen}
                >
                  <PopoverTrigger
                    render={
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-between font-normal text-muted-foreground"
                      >
                        <span className="truncate">
                          {allowedPartitions.length > 0
                            ? `已选择 ${allowedPartitions.length} 个分区，点击继续添加或调整`
                            : '从 B 站新版分区列表选择（留空不限制）'}
                        </span>
                        <ChevronDown className="size-3.5 shrink-0 opacity-60" />
                      </Button>
                    }
                  />
                  <PopoverContent
                    align="start"
                    className="w-[min(calc(100vw-48px),24rem)] p-2.5 space-y-2"
                  >
                    <div className="relative">
                      <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={partitionSearch}
                        onChange={(e) => setPartitionSearch(e.target.value)}
                        placeholder="搜索主分区或子分区名称..."
                        className="pl-8"
                      />
                    </div>
                    <ScrollArea className="h-64 pr-2">
                      {loadingPartitions ? (
                        <div className="py-8 flex-center gap-2 text-xs text-muted-foreground">
                          <Spin />
                          <span>正在加载分区列表...</span>
                        </div>
                      ) : filteredZones.length === 0 ? (
                        <div className="py-8 text-center text-xs text-muted-foreground">
                          未找到匹配的 B 站分区
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {filteredZones.map((zone) => (
                            <div
                              key={zone.id}
                              className="space-y-1"
                            >
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                className="w-full justify-between font-semibold text-foreground"
                                onClick={() => togglePartition(zone.name)}
                              >
                                <span>{zone.name}（整区）</span>
                                {allowedPartitions.includes(zone.name) ? (
                                  <Check className="size-3.5 text-brand" />
                                ) : null}
                              </Button>
                              <div className="flex flex-wrap gap-1 pl-2">
                                {zone.subs.map((sub) => {
                                  const selected = allowedPartitions.includes(sub.name)
                                  return (
                                    <Button
                                      key={sub.id}
                                      type="button"
                                      size="xs"
                                      variant={selected ? 'default' : 'outline'}
                                      onClick={() => togglePartition(sub.name)}
                                    >
                                      {sub.name}
                                    </Button>
                                  )
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </ScrollArea>
                  </PopoverContent>
                </Popover>

                {allowedPartitions.length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {allowedPartitions.map((p) => (
                      <Badge
                        key={p}
                        variant="secondary"
                        size="xs"
                        className="gap-1 cursor-pointer"
                        onClick={() => removePartition(p)}
                      >
                        <span>{p}</span>
                        <X className="size-3 text-muted-foreground hover:text-foreground" />
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  label="重复视频策略"
                  className="min-w-0"
                >
                  <Select
                    value={String(model.duplicatePolicy)}
                    onValueChange={(val) => {
                      if (val != null) {
                        setModel((prev) => ({
                          ...prev,
                          duplicatePolicy: Number(val) as DuplicateVideoPolicy,
                        }))
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={String(DuplicateVideoPolicy.MergeRecommendations)}>
                        合并推荐人
                      </SelectItem>
                      <SelectItem value={String(DuplicateVideoPolicy.Reject)}>直接拒绝</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField
                  label="每人最多推荐"
                  extra={model.maxVideoPerUser ? `${model.maxVideoPerUser} 个` : '不限'}
                  className="min-w-0"
                >
                  <NumberField
                    value={model.maxVideoPerUser}
                    onValueChange={(val) =>
                      setModel((prev) => ({ ...prev, maxVideoPerUser: val ?? 0 }))
                    }
                    min={0}
                    max={100}
                    showButtons={false}
                  />
                </FormField>
              </div>

              <SettingRow
                variant="compact"
                title="推荐理由必填"
                description="投稿时必须附带推荐看点说明"
              >
                <Switch
                  checked={model.requireDescription}
                  onCheckedChange={(checked) =>
                    setModel((prev) => ({ ...prev, requireDescription: checked }))
                  }
                />
              </SettingRow>
            </div>
          ) : null}
        </div>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={loading}
          onClick={onCancel}
        >
          取消
        </Button>
        <Button
          type="button"
          variant="brand"
          disabled={loading}
          onClick={handleSubmit}
        >
          {loading ? <Spin /> : null}
          保存
        </Button>
      </DialogFooter>
    </>
  )
}

export function VideoCollectFormDialog({
  open,
  onOpenChange,
  title,
  initialValue,
  loading = false,
  isDemoMode = false,
  onSubmit,
}: VideoCollectFormDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto scrollbar-thin">
        {open ? (
          <VideoCollectFormBody
            key={initialValue?.id ?? 'create'}
            title={title}
            initialValue={initialValue}
            loading={loading}
            isDemoMode={isDemoMode}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
