<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import { AddBiliBlackList, DelBiliBlackList, DelBlackList, useAccount } from '@/api/account'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { getUserErrorMessage, GuidUtils, useMessage } from '@/shared/utils'

const accountInfo = useAccount()
const message = useMessage()

const biliId = ref<number | null>(null)
const biliName = ref('')
const isAdding = ref(false)

/** 黑名单键为 OUId：由 uid 派生的显示为 UID，开放平台用户显示原始 OpenID */
function displayOuid(ouid: string) {
  return GuidUtils.isGuidFromUserId(ouid) ? `UID ${GuidUtils.guidToLong(ouid)}` : ouid
}

async function addBiliUser() {
  if (!biliId.value || !Number.isSafeInteger(biliId.value) || biliId.value <= 0) {
    message.warning('请输入有效的 B站 UID')
    return
  }
  const ouid = GuidUtils.numToGuid(biliId.value)
  if (Object.hasOwn(accountInfo.value.biliBlackList ?? {}, ouid)) {
    message.warning('该用户已在 B站黑名单中')
    return
  }
  const name = biliName.value.trim() || String(biliId.value)
  isAdding.value = true
  try {
    const data = await AddBiliBlackList(ouid, name)
    if (data.code === 200) {
      message.success(`已将 ${name} 加入 B站黑名单`)
      biliId.value = null
      biliName.value = ''
    } else {
      message.error(getUserErrorMessage(data.message, '添加失败'))
    }
  } catch (err) {
    message.error(getUserErrorMessage(err, '添加失败'))
  } finally {
    isAdding.value = false
  }
}

interface Entry {
  id: string | number
  name: string
  displayId: string
}

const search = ref('')
const selected = ref(new Set<Entry['id']>())
const pending = ref<Entry[]>([])
const confirming = ref(false)
const removing = ref(false)
const groups = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  const bili = Object.entries(accountInfo.value.biliBlackList ?? {}).map(([id, name]) => ({
    id,
    name,
    displayId: displayOuid(id),
  }))
  const site = (accountInfo.value.blackList ?? []).map(({ id, name }) => ({ id, name, displayId: `#${id}` }))
  return [
    { key: 'bili', label: 'B站黑名单', entries: bili },
    { key: 'site', label: '站内黑名单', entries: site },
  ].map((group) => ({
    ...group,
    visible: group.entries.filter((entry) =>
      [entry.name, String(entry.id), entry.displayId].some((value) => value.toLowerCase().includes(keyword)),
    ),
  }))
})
const selectedVisible = computed(() =>
  groups.value.flatMap((group) => group.visible.filter((entry) => selected.value.has(entry.id))),
)

function select(entries: Entry[], checked: boolean) {
  for (const entry of entries) {
    if (checked) selected.value.add(entry.id)
    else selected.value.delete(entry.id)
  }
}

function askRemove(entries: Entry[]) {
  pending.value = entries
  confirming.value = true
}

async function removeEntry({ id }: Entry) {
  const response = typeof id === 'string' ? await DelBiliBlackList(id) : await DelBlackList(id)
  if (response.code !== 200) throw new Error(response.message || '移出失败')
  if (typeof id === 'number') accountInfo.value.blackList = accountInfo.value.blackList.filter((user) => user.id !== id)
  selected.value.delete(id)
}

async function removePending() {
  removing.value = true
  try {
    const failures: string[] = []
    for (const entry of pending.value) {
      try {
        await removeEntry(entry)
      } catch (error) {
        failures.push(`${entry.name}：${getUserErrorMessage(error, '移出失败')}`)
      }
    }
    if (failures.length) message.error(`${failures.length} 条移出失败，${failures[0]}`)
    else message.success(`已移出 ${pending.value.length} 条黑名单记录`)
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <Input
        v-model="search"
        type="search"
        aria-label="搜索黑名单"
        placeholder="搜索昵称、ID 或备注"
        class="max-w-sm"
      />
      <Button
        v-if="selectedVisible.length"
        variant="destructive"
        :disabled="removing"
        @click="askRemove(selectedVisible)"
      >
        <Trash2 />批量移出（{{ selectedVisible.length }}）
      </Button>
    </div>
    <Card
      v-for="group in groups"
      :key="group.key"
      v-reveal="'section'"
    >
      <CardHeader class="flex-row items-center gap-2 p-3.5">
        <CardTitle class="text-xs font-semibold">{{ group.label }}</CardTitle>
        <Badge variant="secondary">{{ group.entries.length }}</Badge>
        <label
          v-if="group.visible.length"
          class="ml-auto flex items-center gap-2 text-xs"
        >
          <Checkbox
            :model-value="group.visible.every((item) => selected.has(item.id))"
            :disabled="removing"
            @update:model-value="select(group.visible, $event === true)"
          />
          全选
        </label>
      </CardHeader>
      <CardContent class="space-y-3">
        <form
          v-if="group.key === 'bili'"
          class="flex flex-wrap items-center gap-2"
          @submit.prevent="addBiliUser"
        >
          <NumberField
            v-model="biliId"
            aria-label="B站 UID"
            placeholder="B站 UID"
            class="w-40 font-mono"
            :show-buttons="false"
          />
          <Input
            v-model="biliName"
            aria-label="备注名"
            placeholder="备注名（可选）"
            class="w-48"
          />
          <Button
            type="submit"
            variant="brand"
            :loading="isAdding"
            :disabled="!biliId || removing"
            ><Plus />添加</Button
          >
        </form>
        <ul
          v-if="group.visible.length"
          class="divide-y divide-border rounded-md border border-border"
        >
          <li
            v-for="item in group.visible"
            :key="item.id"
            v-reveal="'row'"
            class="flex items-center gap-2 px-3 py-2 text-xs"
          >
            <Checkbox
              :model-value="selected.has(item.id)"
              :aria-label="`选择 ${item.name}`"
              :disabled="removing"
              @update:model-value="select([item], $event === true)"
            />
            <span class="min-w-0 truncate font-medium">{{ item.name }}</span>
            <code class="min-w-0 break-all rounded bg-muted px-1.5 text-muted-foreground">{{ item.displayId }}</code>
            <SimpleTooltip content="移出黑名单">
              <Button
                size="icon-xs"
                variant="ghost"
                class="ml-auto text-destructive"
                :aria-label="`移出 ${item.name}`"
                :disabled="removing"
                @click="askRemove([item])"
              >
                <Trash2 />
              </Button>
            </SimpleTooltip>
          </li>
        </ul>
        <Empty
          v-else
          size="small"
          :description="search.trim() ? '没有匹配的记录' : `暂无${group.label}`"
        />
      </CardContent>
    </Card>
    <AlertDialog v-model:open="confirming">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>确认移出黑名单？</AlertDialogTitle>
          <AlertDialogDescription>
            移出后，{{
              pending.length === 1 ? pending[0]?.name : `所选的 ${pending.length} 个账号`
            }}将恢复相应的互动权限。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="removePending"
            >确认移出</AlertDialogAction
          >
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
