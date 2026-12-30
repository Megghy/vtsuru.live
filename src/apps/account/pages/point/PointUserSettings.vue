<script setup lang="ts">
import { FileText as DocumentText24Regular, LogOut } from 'lucide-vue-next'
import { ref } from 'vue'

import { useAccount } from '@/api/account'
import AccountPageHeader from '@/apps/account/components/AccountPageHeader.vue'
import AccountSecurityPanel from '@/apps/account/components/AccountSecurityPanel.vue'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { Button } from '@/shared/ui/button'
import { Popconfirm } from '@/shared/ui/popconfirm'

import AccountAccessPanel from './settings/AccountAccessPanel.vue'
import AddressSettingsPanel from './settings/AddressSettingsPanel.vue'
import AgreementDialog from './settings/AgreementDialog.vue'
import AuthorizedAppsPanel from './settings/AuthorizedAppsPanel.vue'

import './settings/pointUserSettings.css'

const addressPanel = ref<InstanceType<typeof AddressSettingsPanel>>()
const account = useAccount()
const biliAuth = useBiliAuth()
const accountPanel = ref<InstanceType<typeof AccountAccessPanel>>()
const securityPanel = ref<InstanceType<typeof AccountSecurityPanel>>()
const authorizedAppsPanel = ref<InstanceType<typeof AuthorizedAppsPanel>>()
const showAgreement = ref(false)

function handleLogout() {
  void biliAuth.signOut()
}

function reset() {
  addressPanel.value?.reset()
  accountPanel.value?.reset()
  securityPanel.value?.reset()
  authorizedAppsPanel.value?.reset()
  showAgreement.value = false
}

defineExpose({ reset })
</script>

<template>
  <div class="point-settings">
    <AccountPageHeader
      title="账户设置"
      subtitle="管理当前B站认证身份、账号安全与收货地址。"
    >
      <template #actions>
        <Button
          variant="outline"
          class="flex items-center gap-1.5"
          @click="showAgreement = true"
        >
          <component
            :is="DocumentText24Regular"
            class="size-4"
          />
          用户协议
        </Button>
        <Popconfirm
          title="确定退出当前登录？"
          description="退出后需要重新完成B站认证或登录站内账号。"
          positive-text="退出登录"
          negative-text="取消"
          align="end"
          @positive-click="handleLogout"
        >
          <template #trigger>
            <Button
              variant="outline"
              class="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut class="size-4" />
              退出登录
            </Button>
          </template>
        </Popconfirm>
      </template>
    </AccountPageHeader>

    <div class="point-settings__sections">
      <AccountAccessPanel ref="accountPanel" />
      <AccountSecurityPanel
        v-if="account.id"
        ref="securityPanel"
        hide-logout
      />
      <AuthorizedAppsPanel ref="authorizedAppsPanel" />
      <AddressSettingsPanel
        ref="addressPanel"
        @show-agreement="showAgreement = true"
      />
    </div>

    <AgreementDialog v-model:show="showAgreement" />
  </div>
</template>
