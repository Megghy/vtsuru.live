<script setup lang="ts">
import RegisterAndLogin from '@/domains/auth/RegisterAndLogin.vue'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'

defineProps<{ isAudienceAuthed: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ openAudience: [] }>()
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-w-md p-4">
      <DialogHeader>
        <DialogTitle class="text-sm">注册 / 登录</DialogTitle>
      </DialogHeader>
      <div class="flex flex-col gap-3 py-2">
        <Alert
          size="sm"
          class="bg-primary/5 border-primary/20"
        >
          <AlertDescription>
            <div class="text-center text-xs">查看积分、订单、提问、投稿与点播记录，发送一条B站弹幕即可登录。</div>
            <div class="flex justify-center mt-2">
              <Button @click="emit('openAudience')">
                {{ isAudienceAuthed ? '进入用户中心' : 'B站弹幕登录' }}
              </Button>
            </div>
          </AlertDescription>
        </Alert>

        <RegisterAndLogin
          closable
          @close="open = false"
        />
      </div>
    </DialogContent>
  </Dialog>
</template>
