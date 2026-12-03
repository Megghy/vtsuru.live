import { Cake, Lock, ShieldCheck, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Empty } from './feedback'
import { FormField, SettingRow } from './form-field'
import { MonthDayPicker } from './month-day-picker'
import { Popconfirm } from './popconfirm'
import { Avatar, AvatarFallback, AvatarImage } from './primitives/avatar'
import { Badge } from './primitives/badge'
import { Button } from './primitives/button'
import { Checkbox } from './primitives/checkbox'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './primitives/dialog'
import { Input } from './primitives/input'
import { Switch } from './primitives/switch'
import { Textarea } from './primitives/textarea'

export interface FanCardFormValues {
  preferredNickname: string
  pronunciation: string
  birthdayMonth?: number | null
  birthdayDay?: number | null
  likes: string
  interactionPreference: string
  bio: string
  showCardPublicly: boolean
  showBirthdayPublicly: boolean
}

interface FanCardFormDetails extends FanCardFormValues {
  streamerName: string
  streamerAvatar?: string | null
  selfCardPrompt: string
  enableSelfCard: boolean
  submitted: boolean
}

export function FanCardForm({
  initialData,
  fallbackName,
  fallbackAvatar,
  fallbackPrompt,
  onSubmit,
  onWithdraw,
  onClose,
}: {
  initialData: FanCardFormDetails
  fallbackName: string
  fallbackAvatar: string | null
  fallbackPrompt: string
  onSubmit: (values: FanCardFormValues, saveAsTemplate: boolean) => Promise<void>
  onWithdraw: () => Promise<void>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)

  const [preferredNickname, setPreferredNickname] = useState(initialData.preferredNickname || '')
  const [pronunciation, setPronunciation] = useState(initialData.pronunciation || '')
  const [birthdayMonth, setBirthdayMonth] = useState<number | null>(
    initialData.birthdayMonth ?? null,
  )
  const [birthdayDay, setBirthdayDay] = useState<number | null>(initialData.birthdayDay ?? null)
  const [likes, setLikes] = useState(initialData.likes || '')
  const [interactionPreference, setInteractionPreference] = useState(
    initialData.interactionPreference || '',
  )
  const [bio, setBio] = useState(initialData.bio || '')
  const [showCardPublicly, setShowCardPublicly] = useState(Boolean(initialData.showCardPublicly))
  const [showBirthdayPublicly, setShowBirthdayPublicly] = useState(
    Boolean(initialData.showBirthdayPublicly),
  )
  const [saveAsTemplate, setSaveAsTemplate] = useState(!initialData.submitted)

  const promptText = initialData.selfCardPrompt || fallbackPrompt
  const streamerName = initialData.streamerName || fallbackName
  const streamerAvatar = initialData.streamerAvatar ?? fallbackAvatar

  const handleSubmit = async () => {
    if (saving || withdrawing) return
    const values: FanCardFormValues = {
      preferredNickname: preferredNickname.trim(),
      pronunciation: pronunciation.trim(),
      birthdayMonth,
      birthdayDay,
      likes: likes.trim(),
      interactionPreference: interactionPreference.trim(),
      bio: bio.trim(),
      showCardPublicly,
      showBirthdayPublicly: showCardPublicly && showBirthdayPublicly,
    }

    setSaving(true)
    try {
      await onSubmit(values, saveAsTemplate)
      toast.success(initialData.submitted ? '已更新粉丝名片' : '已递交粉丝名片')
      onClose()
    } catch (err) {
      toast.error(`递交名片失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleWithdraw = async () => {
    if (saving || withdrawing) return
    setWithdrawing(true)
    try {
      await onWithdraw()
      toast.success('已撤回并清除在该主播处的粉丝名片')
      onClose()
    } catch (err) {
      toast.error(`撤回失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setWithdrawing(false)
    }
  }

  return (
    <>
      <div className="shrink-0 border-b border-border py-4 pr-10 pl-5">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle className="flex items-center gap-2 text-sm">
            <Avatar className="size-6 border border-border">
              <AvatarImage src={streamerAvatar ?? undefined} />
              <AvatarFallback>{(streamerName || 'V').slice(0, 1)}</AvatarFallback>
            </Avatar>
            <span>向 {streamerName || '主播'} 递交粉丝名片</span>
            {initialData.submitted ? <Badge variant="secondary">已递交</Badge> : null}
          </DialogTitle>
          <DialogDescription className="text-xs">
            所有项目均为自愿选填，可随时修改或撤回；仅递交给当前主播，不会自动同步给其他直播间。
          </DialogDescription>
        </DialogHeader>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {!initialData.enableSelfCard ? (
          <div className="p-8 text-center">
            <Empty title="该主播当前暂未开启接收粉丝名片" />
          </div>
        ) : (
          <div className="p-5 space-y-3.5 text-xs">
            {promptText ? (
              <div className="rounded-md border border-brand/25 bg-brand-soft/40 px-3 py-2 text-foreground leading-relaxed">
                {promptText}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="希望主播怎么称呼我"
                description="选填，便于直播时准确叫出你"
              >
                <Input
                  value={preferredNickname}
                  maxLength={40}
                  onChange={(e) => setPreferredNickname(e.target.value)}
                  placeholder="例如：阿白 / 小林"
                />
              </FormField>

              <FormField
                label="名字读音 / 注音"
                description="生僻字或外文 ID 建议标注"
              >
                <Input
                  value={pronunciation}
                  maxLength={60}
                  onChange={(e) => setPronunciation(e.target.value)}
                  placeholder="例如：りん (Rin)"
                />
              </FormField>
            </div>

            <FormField label="生日（仅月/日，介意可不填）">
              <MonthDayPicker
                month={birthdayMonth}
                day={birthdayDay}
                onChange={({ month, day }) => {
                  setBirthdayMonth(month)
                  setBirthdayDay(day)
                }}
              />
              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                <Lock className="size-3 shrink-0" />
                填写并递交后，该主播本人可读取用于生日提醒；是否对其他观众公开由下方开关决定。
              </p>
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="常看内容 / 共同喜好（选填）">
                <Input
                  value={likes}
                  maxLength={120}
                  onChange={(e) => setLikes(e.target.value)}
                  placeholder="例如：爱听日文歌、常看杂谈回"
                />
              </FormField>
              <FormField label="互动偏好（选填）">
                <Input
                  value={interactionPreference}
                  maxLength={120}
                  onChange={(e) => setInteractionPreference(e.target.value)}
                  placeholder="例如：潜水听歌党 / 欢迎随时点名"
                />
              </FormField>
            </div>

            <FormField label="一句话自我介绍 / 入坑契机（选填）">
              <Textarea
                rows={2}
                maxLength={200}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="写一句认识契机或想让主播记住的小事（请勿填写手机号、住址等敏感信息）"
              />
            </FormField>

            <div className="space-y-2 pt-1">
              <div className="font-medium text-foreground flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-emerald-500" />
                对其他观众的公开展示设置
              </div>

              <SettingRow
                title="允许在本主页向其他观众展示我的名片"
                description="关闭时仅当前主播本人可见，其他观众无法查看"
                variant="line"
              >
                <Switch
                  checked={showCardPublicly}
                  onCheckedChange={setShowCardPublicly}
                />
              </SettingRow>

              {showCardPublicly && birthdayMonth && birthdayDay ? (
                <SettingRow
                  title="公开名片中同时展示我的生日（月/日）"
                  description="关闭时其他观众看不到生日；主播本人仍可读取"
                  variant="none"
                >
                  <Switch
                    checked={showBirthdayPublicly}
                    onCheckedChange={setShowBirthdayPublicly}
                  />
                </SettingRow>
              ) : null}
            </div>

            <label className="flex items-center gap-2 text-muted-foreground cursor-pointer select-none pt-1">
              <Checkbox
                checked={saveAsTemplate}
                onCheckedChange={(v) => setSaveAsTemplate(Boolean(v))}
              />
              <span>同时保存为我的默认名片模板，方便下次递交给其他主播</span>
            </label>
          </div>
        )}
      </div>

      {initialData.enableSelfCard ? (
        <DialogFooter className="mx-0 mb-0 flex-row items-center justify-between gap-2 px-5 py-3 shrink-0">
          <div>
            {initialData.submitted ? (
              <Popconfirm
                title="确定撤回名片并清除自填内容吗？"
                confirmText="确认撤回"
                destructive
                onConfirm={handleWithdraw}
              >
                <Button
                  variant="ghost"
                  size="xs"
                  className="text-destructive"
                  disabled={withdrawing || saving}
                >
                  <Trash2 className="size-3.5" />
                  撤回名片
                </Button>
              </Popconfirm>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={onClose}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={saving || withdrawing}
              onClick={() => void handleSubmit()}
            >
              {birthdayMonth && birthdayDay ? <Cake className="size-3.5" /> : null}
              {saving ? '保存中...' : initialData.submitted ? '保存修改' : '递交名片'}
            </Button>
          </div>
        </DialogFooter>
      ) : null}
    </>
  )
}
