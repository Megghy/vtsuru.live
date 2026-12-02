import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  Checkbox,
  Empty,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  Switch,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { FileLock, Info, Plus, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'

import {
  formatFileSize,
  GoodsTypes,
  ServiceFieldType,
  uploadPointFiles,
  VirtualKeySelectionMode,
  type APIFileModel,
  type RequestPointGoodsModel,
  type ServiceConfigData,
  type ServiceField,
  type VirtualAttachmentModel,
} from './types'

let fieldSeed = 0
function nextFieldId() {
  fieldSeed += 1
  return `field-${Date.now().toString(36)}-${fieldSeed}`
}

interface GoodsDeliverySectionProps {
  goods: RequestPointGoodsModel
  onGoodsChange: (updater: (prev: RequestPointGoodsModel) => RequestPointGoodsModel) => void
  privateAttachments: VirtualAttachmentModel[]
  onPrivateAttachmentsChange: (next: VirtualAttachmentModel[]) => void
  isAllowedPrivacyPolicy: boolean
  onPrivacyPolicyChange: (val: boolean) => void
  isDemoMode: boolean
}

export function GoodsDeliverySection({
  goods,
  onGoodsChange,
  privateAttachments,
  onPrivateAttachmentsChange,
  isAllowedPrivacyPolicy,
  onPrivacyPolicyChange,
  isDemoMode,
}: GoodsDeliverySectionProps) {
  const [virtualKeyInput, setVirtualKeyInput] = useState('')
  const [uploadingPrivate, setUploadingPrivate] = useState(false)
  const [optionInputs, setOptionInputs] = useState<Record<string, string>>({})
  const privateInputRef = useRef<HTMLInputElement>(null)

  const addVirtualKeys = () => {
    const parts = virtualKeyInput
      .split(/\r?\n/)
      .map((k) => k.trim())
      .filter(Boolean)
    if (!parts.length) return
    const merged = [...(goods.virtualKeys ?? [])]
    for (const k of parts) {
      if (!merged.includes(k)) merged.push(k)
    }
    onGoodsChange((prev) => ({ ...prev, virtualKeys: merged }))
    setVirtualKeyInput('')
  }

  const handlePrivateFiles = async (files: File[]) => {
    if (!files.length) return
    setUploadingPrivate(true)
    try {
      const uploaded: APIFileModel[] = isDemoMode
        ? files.map((f, idx) => ({
            id: Date.now() + idx,
            name: f.name,
            size: f.size,
            path: '',
            store: 'goods-private',
          }))
        : await uploadPointFiles(files, 'goods-private')
      const next = [...privateAttachments]
      for (const file of uploaded) {
        if (!next.some((item) => item.id === file.id)) {
          next.push({
            id: file.id,
            name: file.name || `附件_${file.id}`,
            size: file.size ?? 0,
          })
        }
      }
      onPrivateAttachmentsChange(next)
      toast.success(`已上传 ${uploaded.length} 个私有附件`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '私有附件上传失败')
    } finally {
      setUploadingPrivate(false)
    }
  }

  const serviceConfig: ServiceConfigData = goods.serviceConfig ?? {
    fields: [],
    rules: '',
    paused: false,
  }

  const updateServiceConfig = (patch: Partial<ServiceConfigData>) => {
    onGoodsChange((prev) => ({
      ...prev,
      serviceConfig: {
        ...(prev.serviceConfig ?? { fields: [], rules: '', paused: false }),
        ...patch,
      },
    }))
  }

  const applyPreset = (preset: string) => {
    const mk = (
      id: string,
      label: string,
      type: ServiceFieldType,
      required = true,
    ): ServiceField => ({
      id,
      label,
      type,
      required,
      options: [],
    })
    const map: Record<string, ServiceField[]> = {
      commission: [
        mk('title', '需求描述', ServiceFieldType.Textarea),
        mk('reference', '参考链接', ServiceFieldType.Url, false),
        mk('usage', '用途与补充说明', ServiceFieldType.Textarea, false),
      ],
      media: [
        mk('script', '脚本或文案', ServiceFieldType.Textarea),
        mk('style', '风格 / 语气偏好', ServiceFieldType.Text, false),
        mk('reference', '参考链接', ServiceFieldType.Url, false),
      ],
      appointment: [
        mk('preferred-time', '期望时间段', ServiceFieldType.Text),
        mk('topic', '主题与需求', ServiceFieldType.Textarea),
        mk('notes', '补充说明', ServiceFieldType.Textarea, false),
      ],
    }
    if (map[preset]) updateServiceConfig({ fields: map[preset] })
  }

  if (goods.type === GoodsTypes.Virtual) {
    return (
      <div className="space-y-4">
        <FormField
          label="交付内容"
          required
          description="支持使用 {key} 占位符，启用密钥自动发放时将自动替换为分配的密钥"
        >
          <Textarea
            value={goods.content ?? ''}
            placeholder="兑换后向用户展示的虚拟内容（如网盘链接、兑换码模板 {key} 等）"
            maxLength={500}
            rows={3}
            onChange={(e) => onGoodsChange((prev) => ({ ...prev, content: e.target.value }))}
          />
        </FormField>

        <FormField label="卡密 / 密钥自动发放">
          <ToggleGroup
            value={[String(goods.keySelectionMode)]}
            onValueChange={(vals) => {
              const next = vals[vals.length - 1]
              if (next !== undefined) {
                onGoodsChange((prev) => ({
                  ...prev,
                  keySelectionMode: Number(next) as VirtualKeySelectionMode,
                }))
              }
            }}
          >
            <ToggleGroupItem value={String(VirtualKeySelectionMode.None)}>
              不使用密钥
            </ToggleGroupItem>
            <ToggleGroupItem value={String(VirtualKeySelectionMode.Random)}>
              随机分配
            </ToggleGroupItem>
            <ToggleGroupItem value={String(VirtualKeySelectionMode.Sequential)}>
              顺序分配
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        {goods.keySelectionMode !== VirtualKeySelectionMode.None && (
          <FormField
            label="卡密库"
            extra={`已添加 ${goods.virtualKeys?.length ?? 0} 个密钥，兑换时将自动分配并消耗`}
          >
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <Textarea
                  value={virtualKeyInput}
                  onChange={(e) => setVirtualKeyInput(e.target.value)}
                  placeholder="输入卡密或密钥（支持每行一个批量粘贴）"
                  rows={2}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!virtualKeyInput.trim()}
                  onClick={addVirtualKeys}
                >
                  添加
                </Button>
              </div>
              {(goods.virtualKeys?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto scrollbar-thin p-1">
                  {goods.virtualKeys?.map((key) => (
                    <Badge
                      key={key}
                      variant="secondary"
                      className="gap-1 font-mono"
                    >
                      <span>{key}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`删除密钥 ${key}`}
                        onClick={() =>
                          onGoodsChange((prev) => ({
                            ...prev,
                            virtualKeys: (prev.virtualKeys ?? []).filter((k) => k !== key),
                          }))
                        }
                      >
                        <X className="size-3" />
                      </Button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </FormField>
        )}

        <FormField
          label="私有附件文件"
          description="支持图片、音视频、文档及 zip/7z/rar 压缩包；仅对已兑换用户签发临期下载链接"
        >
          <div className="space-y-2">
            <input
              ref={privateInputRef}
              type="file"
              multiple
              className="sr-only"
              onChange={(e) => {
                const list = e.target.files ? Array.from(e.target.files) : []
                e.target.value = ''
                void handlePrivateFiles(list)
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={uploadingPrivate}
              onClick={() => privateInputRef.current?.click()}
            >
              <FileLock className="size-3.5" />
              {uploadingPrivate ? '上传中...' : '上传私有附件 (≤10MB)'}
            </Button>

            {privateAttachments.length > 0 && (
              <div className="space-y-1">
                {privateAttachments.map((file) => (
                  <div
                    key={file.id}
                    className="flex-between px-2.5 py-1.5 rounded border border-border bg-muted/30 text-xs"
                  >
                    <span className="truncate font-medium">{file.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-muted-foreground tabular-nums">
                        {formatFileSize(file.size)}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="删除附件"
                        onClick={() =>
                          onPrivateAttachmentsChange(
                            privateAttachments.filter((item) => item.id !== file.id),
                          )
                        }
                      >
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </FormField>
      </div>
    )
  }

  if (goods.type === GoodsTypes.Physical) {
    const isDirect = goods.collectUrl == null
    return (
      <div className="space-y-4">
        <FormField label="收货地址收集方式">
          <ToggleGroup
            value={[isDirect ? 'direct' : 'external']}
            onValueChange={(vals) => {
              const mode = vals[vals.length - 1]
              if (!mode) return
              if (mode === 'direct') {
                onGoodsChange((prev) => ({
                  ...prev,
                  collectUrl: undefined,
                  embedCollectUrl: false,
                }))
              } else {
                onGoodsChange((prev) => ({ ...prev, collectUrl: prev.collectUrl ?? '' }))
              }
            }}
          >
            <ToggleGroupItem value="direct">通过本站直接收集</ToggleGroupItem>
            <ToggleGroupItem value="external">使用站外链接收集</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        {isDirect ? (
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/30 p-3">
            <Checkbox
              id="goods-privacy-policy"
              checked={isAllowedPrivacyPolicy}
              onCheckedChange={(v) => onPrivacyPolicyChange(Boolean(v))}
            />
            <label
              htmlFor="goods-privacy-policy"
              className="text-xs cursor-pointer"
            >
              我已阅读并同意本站收货信息收集与隐私保护协议，并承诺仅用于礼物寄送
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <FormField
              label="站外收集链接"
              required
            >
              <Input
                value={goods.collectUrl ?? ''}
                onChange={(e) => onGoodsChange((prev) => ({ ...prev, collectUrl: e.target.value }))}
                placeholder="请输入收集表单链接（如腾讯文档、问卷星、表单链接等）"
                maxLength={300}
              />
            </FormField>
            <div className="flex items-center gap-2">
              <Checkbox
                id="goods-embed-collect"
                checked={Boolean(goods.embedCollectUrl)}
                onCheckedChange={(v) =>
                  onGoodsChange((prev) => ({ ...prev, embedCollectUrl: Boolean(v) }))
                }
              />
              <label
                htmlFor="goods-embed-collect"
                className="text-xs cursor-pointer"
              >
                尝试将外部收集表单直接内嵌到网页中展示
              </label>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Alert>
        <AlertDescription>服务兑换会先收集需求，再由你在订单中安排和交付。</AlertDescription>
      </Alert>

      <SettingRow
        title="接单状态"
        description="暂停后不会接受新的兑换，已有订单仍可继续处理。"
      >
        <Switch
          checked={!serviceConfig.paused}
          onCheckedChange={(v) => updateServiceConfig({ paused: !v })}
        />
      </SettingRow>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="预计完成周期（天）">
          <NumberField
            min={1}
            value={serviceConfig.estimatedDays ?? null}
            onValueChange={(val) => updateServiceConfig({ estimatedDays: val ?? undefined })}
            placeholder="可选，例如 7"
          />
        </FormField>
        <FormField label="最大未完成订单数">
          <NumberField
            min={1}
            value={serviceConfig.maxActiveOrders ?? null}
            onValueChange={(val) => updateServiceConfig({ maxActiveOrders: val ?? undefined })}
            placeholder="不限制"
          />
        </FormField>
      </div>

      <FormField label="服务规则与交付说明">
        <Textarea
          rows={3}
          maxLength={3000}
          value={serviceConfig.rules ?? ''}
          onChange={(e) => updateServiceConfig({ rules: e.target.value })}
          placeholder="例如：包含几次修改、如何确认时间、哪些需求无法承接，以及成品交付方式。"
        />
      </FormField>

      <div className="space-y-3 pt-1">
        <div className="flex-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-foreground">兑换时收集的需求</span>
            <SimpleTooltip content="字段会保存到订单快照，修改字段标题不会影响已有订单">
              <Info className="size-3.5 text-muted-foreground cursor-help" />
            </SimpleTooltip>
          </div>
          <div className="flex items-center gap-2">
            <Select onValueChange={(v) => v && applyPreset(String(v))}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="套用轻量模板" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="commission">通用约稿</SelectItem>
                <SelectItem value="media">音声 / 视频定制</SelectItem>
                <SelectItem value="appointment">预约陪伴 / 连麦</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                updateServiceConfig({
                  fields: [
                    ...(serviceConfig.fields ?? []),
                    {
                      id: nextFieldId(),
                      label: '',
                      type: ServiceFieldType.Text,
                      required: true,
                      options: [],
                    },
                  ],
                })
              }
            >
              <Plus className="size-3.5" />
              添加字段
            </Button>
          </div>
        </div>

        {(serviceConfig.fields ?? []).length === 0 ? (
          <Empty
            description="暂不收集额外需求，兑换后可通过订单留言沟通"
            className="py-6 border rounded-lg border-dashed"
          />
        ) : (
          <div className="space-y-2.5">
            {serviceConfig.fields.map((field, index) => (
              <Card
                key={field.id || index}
                className="p-3 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField
                    label="字段名称"
                    required
                  >
                    <Input
                      value={field.label}
                      maxLength={100}
                      placeholder="例如：需求描述"
                      onChange={(e) => {
                        const next = serviceConfig.fields.map((f, i) =>
                          i === index ? { ...f, label: e.target.value } : f,
                        )
                        updateServiceConfig({ fields: next })
                      }}
                    />
                  </FormField>

                  <FormField label="字段类型">
                    <div className="flex items-center gap-2">
                      <Select
                        value={String(field.type)}
                        onValueChange={(val) => {
                          if (val == null) return
                          const nextType = Number(val) as ServiceFieldType
                          const next = serviceConfig.fields.map((f, i) =>
                            i === index
                              ? {
                                  ...f,
                                  type: nextType,
                                  options:
                                    nextType === ServiceFieldType.Select ||
                                    nextType === ServiceFieldType.MultiSelect
                                      ? f.options
                                      : [],
                                }
                              : f,
                          )
                          updateServiceConfig({ fields: next })
                        }}
                      >
                        <SelectTrigger className="flex-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={String(ServiceFieldType.Text)}>短文本</SelectItem>
                          <SelectItem value={String(ServiceFieldType.Textarea)}>长文本</SelectItem>
                          <SelectItem value={String(ServiceFieldType.Select)}>单选</SelectItem>
                          <SelectItem value={String(ServiceFieldType.MultiSelect)}>多选</SelectItem>
                          <SelectItem value={String(ServiceFieldType.Url)}>链接</SelectItem>
                          <SelectItem value={String(ServiceFieldType.Date)}>日期</SelectItem>
                          <SelectItem value={String(ServiceFieldType.Number)}>数字</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="删除字段"
                        className="text-destructive"
                        onClick={() =>
                          updateServiceConfig({
                            fields: serviceConfig.fields.filter((_, i) => i !== index),
                          })
                        }
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </FormField>

                  {(field.type === ServiceFieldType.Select ||
                    field.type === ServiceFieldType.MultiSelect) && (
                    <FormField
                      label="可选项配置"
                      className="col-span-full"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Input
                            value={optionInputs[field.id] ?? ''}
                            onChange={(e) =>
                              setOptionInputs((prev) => ({ ...prev, [field.id]: e.target.value }))
                            }
                            placeholder="输入选项名称后按回车或点击添加"
                            className="flex-1"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                const text = (optionInputs[field.id] ?? '').trim()
                                if (!text) return
                                const next = serviceConfig.fields.map((f, i) =>
                                  i === index
                                    ? { ...f, options: [...new Set([...(f.options ?? []), text])] }
                                    : f,
                                )
                                updateServiceConfig({ fields: next })
                                setOptionInputs((prev) => ({ ...prev, [field.id]: '' }))
                              }
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              const text = (optionInputs[field.id] ?? '').trim()
                              if (!text) return
                              const next = serviceConfig.fields.map((f, i) =>
                                i === index
                                  ? { ...f, options: [...new Set([...(f.options ?? []), text])] }
                                  : f,
                              )
                              updateServiceConfig({ fields: next })
                              setOptionInputs((prev) => ({ ...prev, [field.id]: '' }))
                            }}
                          >
                            添加选项
                          </Button>
                        </div>
                        {(field.options?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {field.options?.map((opt, optIdx) => (
                              <Badge
                                key={optIdx}
                                variant="secondary"
                                className="gap-1"
                              >
                                <span>{opt}</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label={`移除选项 ${opt}`}
                                  onClick={() => {
                                    const next = serviceConfig.fields.map((f, i) =>
                                      i === index
                                        ? {
                                            ...f,
                                            options: (f.options ?? []).filter(
                                              (_, j) => j !== optIdx,
                                            ),
                                          }
                                        : f,
                                    )
                                    updateServiceConfig({ fields: next })
                                  }}
                                >
                                  <X className="size-3" />
                                </Button>
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </FormField>
                  )}

                  <div className="col-span-full flex items-center gap-2 pt-1">
                    <Checkbox
                      id={`svc-req-${field.id}`}
                      checked={field.required}
                      onCheckedChange={(v) => {
                        const next = serviceConfig.fields.map((f, i) =>
                          i === index ? { ...f, required: Boolean(v) } : f,
                        )
                        updateServiceConfig({ fields: next })
                      }}
                    />
                    <label
                      htmlFor={`svc-req-${field.id}`}
                      className="text-xs cursor-pointer"
                    >
                      兑换时必须填写
                    </label>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
