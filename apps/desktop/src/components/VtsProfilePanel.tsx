import {
  Badge,
  Button,
  confirm,
  Empty,
  FormField,
  Input,
  SettingRow,
  Switch,
  toast,
} from '@vtsuru/ui'
import { Download, Link2, Plus, Upload } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { exportVtsProfileFile } from '../stores/vtsProfileFile'
import type { VtsProfile } from '../stores/vtsProfiles'
import { useVtsStore } from '../stores/vtsStore'
import { SectionCard } from './SectionCard'

type RunProfileAction = (action: () => Promise<void>, success: string) => Promise<void>

async function downloadProfile(profile: VtsProfile) {
  const file = exportVtsProfileFile(profile)
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
  )
  const anchor = document.createElement('a')
  const safeName = profile.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60)
  anchor.href = url
  anchor.download = `vts_profile_${safeName}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

function ProfileItem({
  profile,
  active,
  busy,
  run,
}: {
  profile: VtsProfile
  active: boolean
  busy: boolean
  run: RunProfileAction
}) {
  const { id, name, modelId, modelName, autoApplyOnModelLoad } = profile
  const currentModelId = useVtsStore((state) => state.currentModelId)
  const currentModelName = useVtsStore((state) => state.currentModelName)
  const save = useVtsStore((state) => state.saveProfile)
  const apply = useVtsStore((state) => state.applyProfile)
  const capture = useVtsStore((state) => state.captureProfile)
  const remove = useVtsStore((state) => state.deleteProfile)
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const nameId = useId()
  const trimmed = (nameDraft ?? name).trim()
  const canBind = Boolean(currentModelId && modelId !== currentModelId)
  const binding = canBind
    ? { modelId: currentModelId ?? undefined, modelName: currentModelName ?? undefined }
    : { modelId: undefined, modelName: undefined, autoApplyOnModelLoad: false }

  async function confirmAction(action: () => Promise<void>, title: string, description: string) {
    if (await confirm({ title, description, destructive: true })) await run(action, title)
  }

  return (
    <article
      className="space-y-3 rounded-md border border-border p-3"
      aria-label={name}
    >
      <div className="flex flex-wrap items-end gap-2">
        <FormField
          label="方案名称"
          htmlFor={nameId}
          className="flex-1"
        >
          <Input
            id={nameId}
            value={nameDraft ?? name}
            onChange={(event) => setNameDraft(event.target.value)}
            maxLength={60}
          />
        </FormField>
        <Button
          variant="outline"
          disabled={busy || !trimmed || trimmed === name}
          onClick={() =>
            void run(async () => {
              await save({ ...profile, name: trimmed })
              setNameDraft(null)
            }, '已保存方案名称')
          }
        >
          保存名称
        </Button>
        {active && <Badge variant="secondary">当前方案</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{modelName || modelId || '未绑定模型'}</Badge>
        {(canBind || modelId) && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(
                () => save({ ...profile, ...binding }),
                canBind ? '已绑定模型' : '已解除模型绑定',
              )
            }
          >
            <Link2 />
            {canBind ? '绑定当前模型' : '解除模型绑定'}
          </Button>
        )}
      </div>
      <SettingRow
        title="模型加载时自动应用"
        variant="compact"
      >
        <Switch
          aria-label="模型加载时自动应用"
          checked={autoApplyOnModelLoad}
          disabled={busy || !modelId}
          onCheckedChange={(value) =>
            void run(() => save({ ...profile, autoApplyOnModelLoad: value }), '已保存自动应用设置')
          }
        />
      </SettingRow>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy}
          onClick={() => void run(() => apply(id), '已应用配置方案')}
        >
          应用方案
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            void confirmAction(
              () => capture(id),
              '用当前配置覆盖',
              `将当前 VTS 配置保存到「${name}」？`,
            )
          }
        >
          用当前配置覆盖
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => downloadProfile(profile), '已导出配置文件')}
        >
          <Download /> 导出方案
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => void confirmAction(() => remove(id), '删除配置方案', `删除「${name}」？`)}
        >
          删除方案
        </Button>
      </div>
    </article>
  )
}

export function VtsProfilePanel() {
  const profiles = useVtsStore((state) => state.profiles)
  const activeId = useVtsStore((state) => state.currentProfileId)
  const modelName = useVtsStore((state) => state.currentModelName)
  const create = useVtsStore((state) => state.createProfile)
  const importProfile = useVtsStore((state) => state.importProfile)
  const picker = useRef<HTMLInputElement>(null)
  const lastError = useVtsStore((state) => state.lastError)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true)
    try {
      await action()
      toast.success(success)
    } catch (error) {
      toast.error('配置方案操作失败', { description: String(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard
      title="配置方案"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <Upload /> 导入方案
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              void run(
                () => create(modelName ? `${modelName} 方案` : '新配置方案'),
                '已创建配置方案',
              )
            }
          >
            <Plus />
            新建方案
          </Button>
        </div>
      }
    >
      <Input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="配置方案 JSON 文件"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file)
            void run(async () => {
              if (file.size > 20 * 1024 * 1024) throw new Error('配置文件不能超过 20 MB')
              await importProfile(JSON.parse((await file.text()).replace(/^\uFEFF/, '')))
            }, '已导入配置方案')
        }}
      />
      {lastError && (
        <p
          role="status"
          className="mb-3 text-sm text-muted-foreground"
        >
          {lastError}
        </p>
      )}
      {profiles.length === 0 ? (
        <Empty description="保存当前机位、动作宏、Deck 和联动设置，以便切换时恢复" />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {profiles.map((profile) => (
            <ProfileItem
              key={profile.id}
              profile={profile}
              active={activeId === profile.id}
              busy={busy}
              run={run}
            />
          ))}
        </div>
      )}
    </SectionCard>
  )
}
