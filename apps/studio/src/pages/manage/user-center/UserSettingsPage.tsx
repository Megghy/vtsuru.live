import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  PageHeader,
  ScrollArea,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { FileText, MapPin, ShieldCheck, UserCheck } from 'lucide-react'
import { useState } from 'react'

import { UserSettingsAddressTab } from './UserSettingsAddressTab'
import { UserSettingsBiliTab } from './UserSettingsBiliTab'
import { UserSettingsSecurityTab } from './UserSettingsSecurityTab'

export function UserSettingsPage() {
  const [activeTab, setActiveTab] = useState<'address' | 'bili' | 'security'>('address')
  const [agreementOpen, setAgreementOpen] = useState(false)

  return (
    <div className="space-y-4">
      <PageHeader
        title="账户设置"
        description="管理你的收件地址、B 站快捷认证凭据与站内账号安全设置。"
        actions={
          <Button
            variant="outline"
            onClick={() => setAgreementOpen(true)}
          >
            <FileText className="size-3.5" />
            用户协议
          </Button>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab((val as 'address' | 'bili' | 'security') || 'address')}
      >
        <TabsList>
          <TabsTrigger value="address">
            <MapPin className="size-3.5" />
            收货地址管理
          </TabsTrigger>
          <TabsTrigger value="bili">
            <UserCheck className="size-3.5" />
            B 站快捷认证与多账号
          </TabsTrigger>
          <TabsTrigger value="security">
            <ShieldCheck className="size-3.5" />
            站内账号安全
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="address"
          className="mt-4"
        >
          <UserSettingsAddressTab onOpenAgreement={() => setAgreementOpen(true)} />
        </TabsContent>

        <TabsContent
          value="bili"
          className="mt-4"
        >
          <UserSettingsBiliTab />
        </TabsContent>

        <TabsContent
          value="security"
          className="mt-4"
        >
          <UserSettingsSecurityTab />
        </TabsContent>
      </Tabs>

      <Dialog
        open={agreementOpen}
        onOpenChange={setAgreementOpen}
      >
        <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>用户协议</DialogTitle>
          </DialogHeader>
          <ScrollArea className="flex-1 min-h-0 max-h-[60vh] pr-3">
            <div className="space-y-3 text-xs text-foreground leading-relaxed">
              <p>
                欢迎使用
                vtsuru.live（以下简称“本网站”）提供的服务。使用本网站即表示您阅读并同意以下条款。
              </p>
              <h3 className="font-semibold text-sm">第1章 收货地址的收集与使用</h3>
              <p className="text-muted-foreground">
                在积分商城兑换或领取需要配送的实物礼物时，您需提供收件人姓名、联系电话及收货地址。本网站仅将此类信息用于商品配送与订单履约，并采取加密与访问隔离措施，未经同意不向无关第三方披露。
              </p>
              <h3 className="font-semibold text-sm">第2章 信息准确与安全责任</h3>
              <p className="text-muted-foreground">
                请确保所填收货信息真实准确；请勿将个人快捷登录链接（#auth=）或账户密码泄漏给他人，因个人保管不当造成的信息泄露或积分损失由用户自行承担。
              </p>
              <h3 className="font-semibold text-sm">第3章 协议更新</h3>
              <p className="text-muted-foreground">
                本网站有权根据业务及法规变化修订本协议并在站内公布。若继续使用服务即视为接受修订后的条款。
              </p>
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  )
}
