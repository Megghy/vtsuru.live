<script setup lang="ts">
import { Loader2, Plus as Add24Regular, RefreshCw as ArrowSync24Regular } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import type { ShippingAddressInfo } from '@/api/generated/model'
import { postApiPointUserUpdateAddress } from '@/api/generated/point/point'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Textarea } from '@/shared/ui/textarea'
import { toast } from '@/shared/utils'
import { formatUserError, getUserErrorMessage } from '@/shared/utils/userError'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

const selected = defineModel<ShippingAddressInfo | undefined>({ required: true })

const useAuth = useBiliAuth()
const biliAuth = computed(() => useAuth.biliAuth)
const addressList = computed(() => biliAuth.value.address ?? [])

const showModal = ref(false)
const saving = ref(false)
const loadingAreas = ref(false)
const current = ref<ShippingAddressInfo>({} as ShippingAddressInfo)
const userAgree = ref(false)
const lastSelectedAddressId = usePersistedStorage<string>('vtsuru:point:last-address-id', '')

function applyDefaultSelection() {
  const list = addressList.value
  if (!list.length) {
    selected.value = undefined
    return
  }
  if (selected.value) {
    const matched = list.find((a) => String(a.id) === String(selected.value?.id))
    if (matched) {
      if (matched !== selected.value) {
        selected.value = matched
      }
      return
    }
  }
  const remembered = lastSelectedAddressId.value
    ? list.find((a) => String(a.id) === lastSelectedAddressId.value)
    : undefined
  selected.value = remembered ?? list[0]
}

watch(
  addressList,
  () => {
    applyDefaultSelection()
  },
  { immediate: true },
)

watch(selected, (val) => {
  if (val?.id) {
    lastSelectedAddressId.value = String(val.id)
  } else if (addressList.value.length > 0) {
    applyDefaultSelection()
  }
})

interface AreaData {
  [province: string]: { [city: string]: { [district: string]: string[] } }
}

const areas = usePersistedStorage<{ createAt: number; data: AreaData }>('Data.Areas', { createAt: 0, data: {} })

async function getArea() {
  if (areas.value && Date.now() - areas.value.createAt < 1000 * 60 * 60 * 24 * 7 && Object.keys(areas.value.data ?? {}).length > 0) {
    return
  }
  loadingAreas.value = true
  try {
    const res = await fetch('https://oss.suki.club/vtsuru/area_data.json')
    if (!res.ok) throw new Error('获取地区数据失败')
    areas.value = { createAt: Date.now(), data: await res.json() }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '加载省市区数据失败'))
  } finally {
    loadingAreas.value = false
  }
}

const toOptions = (obj?: object | string[]) => (Array.isArray(obj) ? obj : Object.keys(obj ?? {}))
const provinceOptions = computed(() => toOptions(areas.value?.data))
const cityOptions = computed(() => toOptions(areas.value?.data?.[current.value.province!]))
const districtOptions = computed(() => toOptions(areas.value?.data?.[current.value.province!]?.[current.value.city!]))
const streetOptions = computed(() =>
  toOptions(areas.value?.data?.[current.value.province!]?.[current.value.city!]?.[current.value.district!]),
)

/** 上级变更时清空下级 */
function setArea(level: 'province' | 'city' | 'district', value: string) {
  const order = ['province', 'city', 'district', 'street'] as const
  current.value[level] = value
  for (const key of order.slice(order.indexOf(level) + 1)) current.value[key] = undefined
}

async function openModal() {
  current.value = {} as ShippingAddressInfo
  userAgree.value = false
  showModal.value = true
  await getArea()
}

async function refreshList() {
  if (!useAuth.isAuthed || !biliAuth.value.id) return
  await useAuth.getAuthInfo()
}

function validate() {
  const a = current.value
  if (!a.province || !a.city || !a.district) return '请选择完整的省市区'
  if (!a.address?.trim()) return '请输入详细地址'
  if (!a.name?.trim()) return '请输入联系人姓名'
  const phoneText = a.phone ? String(a.phone).trim() : ''
  if (!phoneText) return '请输入联系电话'
  if (!/^\d{7,15}$/.test(phoneText)) return '请输入有效的联系电话（7-15位数字）'
  if (!userAgree.value) return '请确认信息真实有效'
  return ''
}

async function save() {
  const invalid = validate()
  if (invalid) {
    toast.warning(invalid)
    return
  }

  saving.value = true
  try {
    const data = await postApiPointUserUpdateAddress(current.value as any, {
      headers: Object.fromEntries(await useAuth.getBiliAuthHeaders()),
    })
    if (data.code !== 200) {
      toast.error(formatUserError('保存失败', data.message))
      return
    }
    toast.success('地址已保存')
    showModal.value = false
    const list = (biliAuth.value.address ??= [])
    const index = list.findIndex((a) => a.id === data.data.id)
    if (index >= 0) list[index] = data.data
    else list.push(data.data)
    selected.value = data.data
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <div class="space-y-1.5">
    <span class="font-medium text-foreground text-xs">收货地址 *</span>
    <div class="flex items-center gap-2">
      <Select
        :model-value="selected?.id ? String(selected.id) : ''"
        @update:model-value="selected = addressList.find((a) => String(a.id) === $event)"
      >
        <SelectTrigger class="flex-1">
          <SelectValue placeholder="请选择收货地址" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem
            v-for="addr in addressList"
            :key="addr.id"
            :value="String(addr.id)"
          >
            {{ addr.name }} ({{ addr.phone }}) · {{ addr.province }}{{ addr.city }}{{ addr.district }}{{ addr.address }}
          </SelectItem>
        </SelectContent>
      </Select>

      <Button
        variant="outline"
        size="icon"
        class="size-8 shrink-0"
        aria-label="新增收货地址"
        @click="openModal"
      >
        <component
          :is="Add24Regular"
          class="size-3.5"
        />
      </Button>
      <Button
        variant="outline"
        size="icon"
        class="size-8 shrink-0"
        aria-label="刷新地址列表"
        @click="refreshList"
      >
        <component
          :is="ArrowSync24Regular"
          class="size-3.5"
        />
      </Button>
    </div>
  </div>

  <Dialog v-model:open="showModal">
    <DialogContent class="sm:max-w-md p-4 space-y-3">
      <DialogHeader class="pb-2 border-b border-border/60">
        <DialogTitle class="text-sm">新增收货地址</DialogTitle>
      </DialogHeader>

      <div class="space-y-3 text-xs">
        <div
          v-if="loadingAreas"
          class="flex items-center gap-2 text-muted-foreground py-1"
        >
          <Loader2 class="size-3.5 animate-spin" />
          <span>正在加载省市区数据...</span>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <FormField
            v-for="field in [
              { key: 'province', label: '省份', options: provinceOptions, disabled: false },
              { key: 'city', label: '城市', options: cityOptions, disabled: !current.province },
              { key: 'district', label: '区县', options: districtOptions, disabled: !current.city },
              { key: 'street', label: '街道 (选填)', options: streetOptions, disabled: !current.district },
            ] as const"
            :key="field.key"
            :label="field.label"
          >
            <Select
              :model-value="current[field.key] || ''"
              :disabled="field.disabled"
              @update:model-value="
                field.key === 'street'
                  ? (current.street = String($event) || undefined)
                  : setArea(field.key, String($event))
              "
            >
              <SelectTrigger>
                <SelectValue :placeholder="field.label" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in field.options"
                  :key="opt"
                  :value="opt"
                >
                  {{ opt }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <FormField
          type="textarea"
          label="详细地址"
          placeholder="楼栋号、单元号、门牌号等"
          v-model="current.address"
        />

        <div class="grid grid-cols-2 gap-2">
          <FormField
            label="联系电话"
            placeholder="手机号"
            class="font-mono"
            :model-value="current.phone ? String(current.phone) : ''"
            @change="(val) => (current.phone = Number(val) || undefined)"
          />
          <FormField
            label="联系人"
            placeholder="姓名"
            v-model="current.name"
          />
        </div>

        <label class="flex items-center gap-1.5 cursor-pointer pt-1">
          <Checkbox v-model:checked="userAgree" />
          <span class="text-xs text-foreground">我确认以上收件信息真实有效</span>
        </label>
      </div>

      <DialogFooter class="pt-2 border-t border-border/60">
        <Button
          variant="outline"
          @click="showModal = false"
        >
          取消
        </Button>
        <Button
          :disabled="!userAgree || saving"
          @click="save"
        >
          保存地址
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
