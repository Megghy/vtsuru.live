import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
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
  Textarea,
  toast,
} from '@vtsuru/ui'
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from 'lucide-react'
import { useRef } from 'react'

import {
  uploadPointFiles,
  type APIFileModel,
  type RequestPointGoodsModel,
  type TempSubPointGoodsModel,
} from './types'

let tempSubItemIdSeed = -1
export function nextTempSubItemId() {
  return tempSubItemIdSeed--
}

interface GoodsSubItemsSectionProps {
  goods: RequestPointGoodsModel
  onGoodsChange: (updater: (prev: RequestPointGoodsModel) => RequestPointGoodsModel) => void
  isDemoMode: boolean
}

export function GoodsSubItemsSection({
  goods,
  onGoodsChange,
  isDemoMode,
}: GoodsSubItemsSectionProps) {
  const subItems = goods.subItems ?? []
  const fileRefs = useRef<Record<number, HTMLInputElement | null>>({})

  const sortSubItems = (mode: 'name' | 'price' | 'stock') => {
    const sorted = [...subItems].sort((a, b) => {
      if (mode === 'name') return (a.name ?? '').localeCompare(b.name ?? '', 'zh-CN')
      if (mode === 'price') return (a.price ?? 0) - (b.price ?? 0)
      return (a.stock ?? Number.MAX_SAFE_INTEGER) - (b.stock ?? Number.MAX_SAFE_INTEGER)
    })
    onGoodsChange((prev) => ({ ...prev, subItems: sorted }))
  }

  const updateSubItem = (index: number, patch: Partial<TempSubPointGoodsModel>) => {
    onGoodsChange((prev) => ({
      ...prev,
      subItems: (prev.subItems ?? []).map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    }))
  }

  const moveSubItem = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= subItems.length) return
    const next = [...subItems]
    const [moved] = next.splice(index, 1)
    if (!moved) return
    next.splice(target, 0, moved)
    onGoodsChange((prev) => ({ ...prev, subItems: next }))
  }

  const uploadSubCover = async (index: number, file: File) => {
    try {
      const uploaded: APIFileModel | undefined = isDemoMode
        ? {
            id: Date.now(),
            name: file.name,
            size: file.size,
            path: URL.createObjectURL(file),
            store: 'goods',
          }
        : (await uploadPointFiles([file], 'goods'))[0]
      if (uploaded) updateSubItem(index, { cover: uploaded })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传款式封面失败')
    }
  }

  return (
    <div className="space-y-3">
      <Alert>
        <AlertDescription>
          前台兑换时观众可选择具体款式；款式价格为最终兑换价，库存按款式独立计算，未单独配置的属性沿用主商品。
        </AlertDescription>
      </Alert>

      <div className="flex-between flex-wrap gap-2 pb-2 border-b border-border/60">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground whitespace-nowrap">单次最多可选:</span>
            <NumberField
              min={0}
              className="w-24"
              value={goods.maxSubItemSelections ?? 0}
              onValueChange={(v) =>
                onGoodsChange((prev) => ({ ...prev, maxSubItemSelections: v ?? 0 }))
              }
            />
            <span className="text-xs text-muted-foreground">种 (0为不限)</span>
          </div>
          <Select onValueChange={(val) => val && sortSubItems(val as 'name' | 'price' | 'stock')}>
            <SelectTrigger className="w-32">
              <SelectValue placeholder="一键排序..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">按名称排序</SelectItem>
              <SelectItem value="price">按价格排序</SelectItem>
              <SelectItem value="stock">按库存排序</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            onGoodsChange((prev) => ({
              ...prev,
              subItems: [
                ...(prev.subItems ?? []),
                {
                  id: nextTempSubItemId(),
                  name: '',
                  price: prev.price ?? 100,
                  stock: undefined,
                  description: undefined,
                  isAllowRebuy: undefined,
                  maxBuyCount: undefined,
                },
              ],
            }))
          }
        >
          <Plus className="size-3.5" />
          添加款式
        </Button>
      </div>

      {subItems.length === 0 ? (
        <Empty
          description="暂无款式，可按需添加多款式规格"
          className="py-6"
        />
      ) : (
        <div className="space-y-3">
          {subItems.map((sub, idx) => {
            const subKey = sub.id ?? idx
            return (
              <Card
                key={subKey}
                className="bg-muted/20"
              >
                <CardContent className="p-3 space-y-3">
                  <div className="flex-between gap-2">
                    <span className="text-xs font-semibold text-primary">款式 #{idx + 1}</span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="上移款式"
                        disabled={idx === 0}
                        onClick={() => moveSubItem(idx, -1)}
                      >
                        <ArrowUp className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="下移款式"
                        disabled={idx >= subItems.length - 1}
                        onClick={() => moveSubItem(idx, 1)}
                      >
                        <ArrowDown className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-destructive"
                        onClick={() =>
                          onGoodsChange((prev) => ({
                            ...prev,
                            subItems: (prev.subItems ?? []).filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 className="size-3.5" />
                        删除
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <FormField
                      label="款式名称"
                      required
                    >
                      <Input
                        value={sub.name}
                        maxLength={100}
                        placeholder="如: 粉色 / 大号"
                        onChange={(e) => updateSubItem(idx, { name: e.target.value })}
                      />
                    </FormField>
                    <FormField
                      label="所需积分"
                      required
                    >
                      <NumberField
                        min={0}
                        value={sub.price ?? 0}
                        onValueChange={(v) => updateSubItem(idx, { price: v ?? 0 })}
                      />
                    </FormField>
                    <FormField label="款式库存">
                      <div className="flex items-center gap-2 min-h-8">
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Checkbox
                            id={`sub-unlim-${subKey}`}
                            checked={sub.stock == null}
                            onCheckedChange={(v) =>
                              updateSubItem(idx, { stock: v ? undefined : 10 })
                            }
                          />
                          <label
                            htmlFor={`sub-unlim-${subKey}`}
                            className="text-xs cursor-pointer"
                          >
                            不限
                          </label>
                        </div>
                        {sub.stock != null && (
                          <NumberField
                            min={0}
                            className="flex-1"
                            value={sub.stock}
                            onValueChange={(v) => updateSubItem(idx, { stock: v ?? 0 })}
                          />
                        )}
                      </div>
                    </FormField>
                  </div>

                  <Accordion className="border-t pt-1">
                    <AccordionItem
                      value="override"
                      className="border-b-0"
                    >
                      <AccordionTrigger className="py-2 text-xs text-muted-foreground hover:no-underline">
                        独立属性覆盖 (可选，默认沿用主商品配置)
                      </AccordionTrigger>
                      <AccordionContent className="pt-2 space-y-3">
                        <FormField label="款式封面">
                          <div className="flex items-center gap-2">
                            <input
                              ref={(el) => {
                                fileRefs.current[subKey] = el
                              }}
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                e.target.value = ''
                                if (file) void uploadSubCover(idx, file)
                              }}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => fileRefs.current[subKey]?.click()}
                            >
                              <Upload className="size-3" />
                              {sub.cover?.name ? `已上传: ${sub.cover.name}` : '上传款式封面'}
                            </Button>
                            {sub.cover && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() => updateSubItem(idx, { cover: undefined })}
                              >
                                清除
                              </Button>
                            )}
                          </div>
                        </FormField>

                        <FormField label="款式描述">
                          <Textarea
                            rows={2}
                            maxLength={500}
                            value={sub.description ?? ''}
                            placeholder="留空则沿用主商品描述"
                            onChange={(e) =>
                              updateSubItem(idx, { description: e.target.value || undefined })
                            }
                          />
                        </FormField>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <FormField label="允许重购">
                            <div className="flex flex-wrap items-center gap-3 min-h-8">
                              <div className="flex items-center gap-1.5">
                                <Checkbox
                                  id={`sub-rebuy-inh-${subKey}`}
                                  checked={sub.isAllowRebuy == null}
                                  onCheckedChange={(v) =>
                                    updateSubItem(idx, { isAllowRebuy: v ? undefined : true })
                                  }
                                />
                                <label
                                  htmlFor={`sub-rebuy-inh-${subKey}`}
                                  className="text-xs cursor-pointer"
                                >
                                  沿用主商品
                                </label>
                              </div>
                              {sub.isAllowRebuy != null && (
                                <div className="flex items-center gap-1.5">
                                  <Checkbox
                                    id={`sub-rebuy-val-${subKey}`}
                                    checked={Boolean(sub.isAllowRebuy)}
                                    onCheckedChange={(v) =>
                                      updateSubItem(idx, { isAllowRebuy: Boolean(v) })
                                    }
                                  />
                                  <label
                                    htmlFor={`sub-rebuy-val-${subKey}`}
                                    className="text-xs cursor-pointer"
                                  >
                                    允许重复兑换
                                  </label>
                                </div>
                              )}
                            </div>
                          </FormField>

                          <FormField label="单人限购数">
                            <div className="flex items-center gap-2 min-h-8">
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Checkbox
                                  id={`sub-max-inh-${subKey}`}
                                  checked={sub.maxBuyCount == null}
                                  onCheckedChange={(v) =>
                                    updateSubItem(idx, { maxBuyCount: v ? undefined : 1 })
                                  }
                                />
                                <label
                                  htmlFor={`sub-max-inh-${subKey}`}
                                  className="text-xs cursor-pointer"
                                >
                                  沿用主商品
                                </label>
                              </div>
                              {sub.maxBuyCount != null && (
                                <NumberField
                                  min={1}
                                  className="flex-1"
                                  value={sub.maxBuyCount}
                                  onValueChange={(v) => updateSubItem(idx, { maxBuyCount: v ?? 1 })}
                                />
                              )}
                            </div>
                          </FormField>
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
