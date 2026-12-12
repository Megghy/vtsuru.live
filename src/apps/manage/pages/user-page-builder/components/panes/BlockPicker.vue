<script setup lang="ts">
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import { useBlockManagerLibrary } from './useBlockManagerLibrary'
const { showAddMenu, blockSearch, addBlockOptions, handleAddBlockMenuSelect } = useBlockManagerLibrary()
</script>
<template>
  <Popover v-model:open="showAddMenu">
    <PopoverTrigger as-child>
      <slot />
    </PopoverTrigger>
    <PopoverContent
      align="end"
      class="w-72 p-2 flex flex-col gap-2"
    >
      <Input
        v-model="blockSearch"
        placeholder="搜索区块名称或关键词"
      />
      <div class="max-h-72 overflow-y-auto scrollbar-thin flex flex-col gap-0.5">
        <template v-if="addBlockOptions.length">
          <template
            v-for="opt in addBlockOptions"
            :key="opt.key"
          >
            <div
              v-if="opt.groupLabel"
              class="flex items-center gap-2 pt-2 pb-1 px-1.5 text-[11px] font-semibold text-muted-foreground select-none"
            >
              <span>{{ opt.groupLabel }}</span>
              <span class="h-px flex-1 bg-border" />
            </div>
            <Button
              v-else
              variant="ghost"
              size="xs"
              class="flex items-center justify-start gap-2 w-full px-2 text-left font-normal"
              @click="handleAddBlockMenuSelect(String(opt.key))"
            >
              <component
                :is="opt.icon"
                v-if="opt.icon"
                class="size-3.5 text-muted-foreground shrink-0"
              />
              <span>{{ opt.label }}</span>
            </Button>
          </template>
        </template>
        <div
          v-else
          class="py-6 flex justify-center"
        >
          <Empty description="没有匹配的区块" />
        </div>
      </div>
    </PopoverContent>
  </Popover>
</template>
