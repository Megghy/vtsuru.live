<script setup lang="ts">
import { saveAs } from 'file-saver'
import { Download, FileSpreadsheet, Loader2, Settings2, Upload } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import * as XLSX from 'xlsx'

import {
  type BatchImportFanEntry,
  batchImportFanProfiles,
  FAN_RELATION_STAGES,
} from '@/api/fanProfile'
import { useFilePicker } from '@/shared/composables/useFilePicker'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, getUserErrorMessage } from '@/shared/utils'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  imported: []
}>()

const DEFAULT_MAPPINGS = {
  uId: 'uid,b站uid,b站id,用户id,bilibiliuid',
  displayName: 'b站昵称,昵称,用户名,姓名,粉丝名,name,uname,displayname',
  nickname: '称呼,常用称呼,备注名,nickname,preferrednickname',
  birthday: '生日,出生日期,月日,birthday',
  birthdayMonth: '生日月,月份,birthmonth,birthdaymonth',
  birthdayDay: '生日日,日期,birthday,birthdayday',
  relationStage: '关系阶段,关系,阶段,stage,relationstage',
  isStarred: '重点关注,星标,关注,starred,isstarred',
  tags: '标签,tag,tags',
  likes: '喜好,喜欢,偏好,likes',
  taboos: '忌讳,雷区,禁忌,taboos',
  note: '备注,手记,说明,note,remark',
}

type MappingKey = keyof typeof DEFAULT_MAPPINGS

interface ParsedRow {
  rowNumber: number
  entry: BatchImportFanEntry
  warning?: string
}

const columnMappings = usePersistedStorage('fan-profile-import-mappings', { ...DEFAULT_MAPPINGS })
const showMappings = ref(false)
const conflictMode = ref<'merge' | 'overwrite'>('merge')
const importing = ref(false)
const selectedFile = ref<File | null>(null)
const dropZoneRef = ref<HTMLElement | null>(null)
const parsedRows = ref<ParsedRow[]>([])

const { open: openPicker, isOverDropZone } = useFilePicker({
  dropZoneRef,
  accept: ['.xlsx', '.xls', '.csv'],
  onError: (msg) => toast.error(msg),
  onSelect: ([file]) => {
    selectedFile.value = file
    void parseFile(file)
  },
})

const validEntries = computed(() => parsedRows.value.filter((r) => !r.warning))
const warningRows = computed(() => parsedRows.value.filter((r) => Boolean(r.warning)))

function getAliasSet(key: MappingKey): string[] {
  const raw = columnMappings.value[key] ?? DEFAULT_MAPPINGS[key]
  return raw
    .split(/[,，]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}

function findColumnIndex(headers: string[], key: MappingKey): number {
  const aliases = getAliasSet(key)
  return headers.findIndex((h) => aliases.includes(h))
}

function parseBool(value: unknown): boolean | undefined {
  const text = String(value ?? '').trim().toLowerCase()
  if (!text) return undefined
  if (['1', 'true', 'yes', 'y', '是', '星标', '重点'].includes(text)) return true
  if (['0', 'false', 'no', 'n', '否'].includes(text)) return false
  return undefined
}

function parseMonthDay(
  rawCombined: unknown,
  rawMonth: unknown,
  rawDay: unknown,
): { month?: number; day?: number; invalid?: boolean } {
  const mNum = Number(String(rawMonth ?? '').trim())
  const dNum = Number(String(rawDay ?? '').trim())
  if (String(rawMonth ?? '').trim() && String(rawDay ?? '').trim()) {
    if (Number.isInteger(mNum) && Number.isInteger(dNum) && mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return { month: mNum, day: dNum }
    }
    return { invalid: true }
  }

  if (typeof rawCombined === 'number' && Number.isFinite(rawCombined) && rawCombined > 1) {
    const parsed = XLSX.SSF.parse_date_code(rawCombined)
    if (parsed && parsed.m >= 1 && parsed.m <= 12 && parsed.d >= 1 && parsed.d <= 31) {
      return { month: parsed.m, day: parsed.d }
    }
  }

  const text = String(rawCombined ?? '').trim()
  if (!text) return {}

  // 支持 3月14日 / 03-14 / 3/14 / 3.14 / 1998-03-14
  const fullDateMatch = text.match(/^\d{4}[-/.](\d{1,2})[-/.](\d{1,2})$/)
  const mdMatch = fullDateMatch ?? text.match(/(\d{1,2})\s*(?:月|[-/.])\s*(\d{1,2})\s*日?/)
  if (!mdMatch) return { invalid: true }

  const month = Number(mdMatch[1])
  const day = Number(mdMatch[2])
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > 31) {
    return { invalid: true }
  }
  return { month, day }
}

function parseTags(value: unknown): string[] | undefined {
  const raw = String(value ?? '').trim()
  if (!raw) return undefined
  const tags = raw
    .replaceAll('，', ',')
    .replaceAll('；', ',')
    .replaceAll(';', ',')
    .replaceAll('／', '/')
    .split(/[,/]/)
    .map((s) => s.trim())
    .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
  return tags.length > 0 ? tags : undefined
}

function normalizeStage(value: unknown): string | undefined {
  const raw = String(value ?? '').trim()
  if (!raw) return undefined
  const matched = FAN_RELATION_STAGES.find((s) => s.value === raw || s.label === raw)
  return matched ? matched.value : undefined
}

async function parseFile(file: File) {
  try {
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' })
    const sheetName = workbook.SheetNames[0]
    if (!sheetName) {
      toast.error('表格中没有可用工作表')
      return
    }
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], { header: 1, defval: '' })
    if (rows.length < 2) {
      parsedRows.value = []
      toast.warning('表格没有数据行')
      return
    }

    const headers = (rows[0] ?? []).map((h) => String(h ?? '').trim().toLowerCase())
    const idx = {
      uId: findColumnIndex(headers, 'uId'),
      displayName: findColumnIndex(headers, 'displayName'),
      nickname: findColumnIndex(headers, 'nickname'),
      birthday: findColumnIndex(headers, 'birthday'),
      birthdayMonth: findColumnIndex(headers, 'birthdayMonth'),
      birthdayDay: findColumnIndex(headers, 'birthdayDay'),
      relationStage: findColumnIndex(headers, 'relationStage'),
      isStarred: findColumnIndex(headers, 'isStarred'),
      tags: findColumnIndex(headers, 'tags'),
      likes: findColumnIndex(headers, 'likes'),
      taboos: findColumnIndex(headers, 'taboos'),
      note: findColumnIndex(headers, 'note'),
    }

    if (idx.uId === -1 && idx.displayName === -1 && idx.nickname === -1) {
      toast.error('未识别到「B站 UID」「B站昵称」或「称呼」列，请检查表头或调整列映射')
      return
    }

    const results: ParsedRow[] = []
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i] ?? []
      if (row.every((cell) => !String(cell ?? '').trim())) continue

      const get = (col: number) => (col >= 0 ? row[col] : undefined)
      const uidRaw = String(get(idx.uId) ?? '').trim()
      const uidNum = uidRaw ? Number(uidRaw) : undefined
      const displayName = String(get(idx.displayName) ?? '').trim()
      const nickname = String(get(idx.nickname) ?? '').trim()

      let warning: string | undefined
      if (uidRaw && (!Number.isInteger(uidNum) || (uidNum ?? 0) <= 0)) {
        warning = `UID 无效 (${uidRaw})`
      } else if (!uidNum && !displayName && !nickname) {
        warning = '缺少 UID 与昵称'
      }

      const md = parseMonthDay(get(idx.birthday), get(idx.birthdayMonth), get(idx.birthdayDay))
      if (!warning && md.invalid) {
        warning = '生日格式无法识别'
      }

      results.push({
        rowNumber: i + 1,
        warning,
        entry: {
          uId: uidNum && uidNum > 0 ? uidNum : undefined,
          displayName: displayName || nickname || (uidNum ? `UID:${uidNum}` : ''),
          nickname: nickname || undefined,
          birthdayMonth: md.month,
          birthdayDay: md.day,
          relationStage: normalizeStage(get(idx.relationStage)),
          isStarred: parseBool(get(idx.isStarred)),
          tags: parseTags(get(idx.tags)),
          likes: String(get(idx.likes) ?? '').trim() || undefined,
          taboos: String(get(idx.taboos) ?? '').trim() || undefined,
          note: String(get(idx.note) ?? '').trim() || undefined,
        },
      })
    }

    parsedRows.value = results
    if (results.length === 0) {
      toast.warning('未解析到有效数据行')
    }
  } catch (err) {
    toast.error(formatUserError('解析文件失败', err))
  }
}

function downloadTemplate() {
  const bom = new Uint8Array([0xef, 0xbb, 0xbf])
  const csv = [
    'B站 UID,B站昵称,称呼,生日,关系阶段,重点关注,标签,喜好,忌讳,备注',
    '10021741,小云,云宝,03-14,核心老粉,是,歌势/常驻,古风/抒情,勿提旧事,每周五都会来',
  ].join('\n')
  saveAs(new Blob([bom, new TextEncoder().encode(csv)], { type: 'text/csv;charset=utf-8;' }), '粉丝档案导入模板.csv')
}

async function handleImport() {
  const entries = validEntries.value.map((r) => r.entry)
  if (entries.length === 0 || importing.value) return

  importing.value = true
  let createdTotal = 0
  let updatedTotal = 0
  let skippedTotal = warningRows.value.length
  const errors: string[] = []

  try {
    // 后端单次接口上限 500 条，超长表格自动分片提交
    for (let i = 0; i < entries.length; i += 500) {
      const chunk = entries.slice(i, i + 500)
      const res = await batchImportFanProfiles({
        entries: chunk,
        conflictMode: conflictMode.value,
      })
      if (res.code === 200 && res.data) {
        createdTotal += res.data.createdCount
        updatedTotal += res.data.updatedCount
        skippedTotal += res.data.skippedCount
        if (res.data.errors?.length) errors.push(...res.data.errors)
      } else {
        toast.error(getUserErrorMessage(res.message, '导入失败'))
        return
      }
    }

    const summary = `已导入：新增 ${createdTotal}，更新 ${updatedTotal}${skippedTotal > 0 ? `，跳过 ${skippedTotal}` : ''}`
    if (errors.length > 0) {
      toast.warning(`${summary}（部分行存在问题：${getUserErrorMessage(errors[0], '请检查表格数据')}）`)
    } else {
      toast.success(summary)
    }

    broadcastFanProfileSync('updated')
    emit('imported')
    emit('update:open', false)
    parsedRows.value = []
    selectedFile.value = null
  } catch (err) {
    toast.error(formatUserError('导入失败', err))
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="w-[calc(100%-2rem)] max-w-3xl max-h-[88dvh] flex flex-col">
      <DialogHeader>
        <DialogTitle>批量导入粉丝档案</DialogTitle>
        <DialogDescription>
          支持 .xlsx / .xls / .csv 表格（可导入问卷星、腾讯文档导出的生日与备注表）
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 min-h-0 space-y-3 overflow-y-auto scrollbar-thin pr-1">
        <div
          ref="dropZoneRef"
          class="rounded-lg border border-dashed p-5 text-center transition-colors cursor-pointer"
          :class="isOverDropZone ? 'border-primary bg-primary/5' : 'border-border bg-muted/30 hover:bg-muted/50'"
          @click="() => openPicker()"
        >
          <FileSpreadsheet class="size-7 mx-auto text-muted-foreground mb-2" />
          <div class="text-xs font-medium text-foreground">
            {{ selectedFile ? `已选择：${selectedFile.name}` : '点击选择或拖拽 Excel / CSV 文件到此处' }}
          </div>
          <div class="flex items-center justify-center gap-2 mt-3">
            <Button
              type="button"
              variant="outline"
              size="xs"
              @click.stop="downloadTemplate"
            >
              <Download class="size-3.5 mr-1" />
              下载模板
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              @click.stop="showMappings = !showMappings"
            >
              <Settings2 class="size-3.5 mr-1" />
              {{ showMappings ? '收起列映射' : '调整列映射' }}
            </Button>
          </div>
        </div>

        <div
          v-if="showMappings"
          class="rounded-lg border border-border bg-muted/20 p-3 space-y-2.5"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-foreground">列头名称匹配（逗号分隔多个候选列名）</span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              @click="columnMappings = { ...DEFAULT_MAPPINGS }"
            >
              重置默认
            </Button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <FormField
              label="B站 UID"
              class="min-w-0"
            >
              <Input v-model="columnMappings.uId" />
            </FormField>
            <FormField
              label="B站昵称"
              class="min-w-0"
            >
              <Input v-model="columnMappings.displayName" />
            </FormField>
            <FormField
              label="称呼"
              class="min-w-0"
            >
              <Input v-model="columnMappings.nickname" />
            </FormField>
            <FormField
              label="生日（月-日）"
              class="min-w-0"
            >
              <Input v-model="columnMappings.birthday" />
            </FormField>
            <FormField
              label="标签"
              class="min-w-0"
            >
              <Input v-model="columnMappings.tags" />
            </FormField>
            <FormField
              label="备注"
              class="min-w-0"
            >
              <Input v-model="columnMappings.note" />
            </FormField>
          </div>
        </div>

        <FormField label="遇到已存在档案时">
          <ToggleGroup
            v-model="conflictMode"
            type="single"
            class="w-full grid grid-cols-2"
          >
            <ToggleGroupItem value="merge">
              保留已有，仅补空白
            </ToggleGroupItem>
            <ToggleGroupItem value="overwrite">
              以表格非空列覆盖
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <Alert
          v-if="warningRows.length > 0"
          variant="warning"
        >
          <AlertDescription class="text-xs">
            {{ warningRows.length }} 行格式存在问题将被跳过（例如第 {{ warningRows[0].rowNumber }} 行：{{ warningRows[0].warning }}）。
          </AlertDescription>
        </Alert>

        <div
          v-if="parsedRows.length > 0"
          class="rounded-lg border border-border overflow-hidden"
        >
          <div class="px-3 py-2 bg-muted/40 border-b border-border flex items-center justify-between text-xs">
            <span class="font-medium text-foreground">预览（有效 {{ validEntries.length }} / 共 {{ parsedRows.length }} 行）</span>
            <Badge
              v-if="warningRows.length > 0"
              variant="secondary"
            >
              跳过 {{ warningRows.length }} 行
            </Badge>
          </div>
          <ScrollArea class="h-52">
            <table class="w-full text-xs text-left">
              <thead class="bg-muted/30 text-muted-foreground sticky top-0">
                <tr>
                  <th class="px-2.5 py-1.5 font-medium">行</th>
                  <th class="px-2.5 py-1.5 font-medium">UID</th>
                  <th class="px-2.5 py-1.5 font-medium">昵称 / 称呼</th>
                  <th class="px-2.5 py-1.5 font-medium">生日</th>
                  <th class="px-2.5 py-1.5 font-medium">标签 / 备注</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                <tr
                  v-for="row in parsedRows.slice(0, 100)"
                  :key="row.rowNumber"
                  :class="row.warning ? 'bg-destructive/5 text-muted-foreground' : ''"
                >
                  <td class="px-2.5 py-1.5 tabular-nums">{{ row.rowNumber }}</td>
                  <td class="px-2.5 py-1.5 tabular-nums">{{ row.entry.uId ?? '-' }}</td>
                  <td class="px-2.5 py-1.5">
                    {{ row.entry.displayName }}
                    <span
                      v-if="row.entry.nickname && row.entry.nickname !== row.entry.displayName"
                      class="text-muted-foreground"
                    >
                      ({{ row.entry.nickname }})
                    </span>
                  </td>
                  <td class="px-2.5 py-1.5 tabular-nums">
                    {{ row.entry.birthdayMonth && row.entry.birthdayDay ? `${row.entry.birthdayMonth}月${row.entry.birthdayDay}日` : '-' }}
                  </td>
                  <td class="px-2.5 py-1.5 max-w-[220px] truncate">
                    <span
                      v-if="row.warning"
                      class="text-destructive"
                    >{{ row.warning }}</span>
                    <span v-else>{{ row.entry.tags?.join('、') || row.entry.note || '-' }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </ScrollArea>
        </div>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="emit('update:open', false)"
        >
          取消
        </Button>
        <Button
          :disabled="validEntries.length === 0 || importing"
          @click="handleImport"
        >
          <Loader2
            v-if="importing"
            class="size-3.5 mr-1.5 animate-spin"
          />
          <Upload
            v-else
            class="size-3.5 mr-1.5"
          />
          导入 {{ validEntries.length }} 条档案
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
