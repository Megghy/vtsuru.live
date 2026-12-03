import {
  arrVal,
  boolVal,
  numVal,
  strVal,
  type WidgetPanelProps,
} from '@vtsuru/obs-controls/panel-utils'
import type { VoiceAvatarMember } from '@vtsuru/shared'
import {
  Button,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  Input,
  NumberField,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
} from '@vtsuru/ui'
import { Mic, MicOff, Plus, Trash2, Volume2 } from 'lucide-react'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

import { OBS_WIDGET_THEME_OPTIONS } from '../types'
import { useVoiceAvatarsMic } from './use-voice-avatars-mic'

export function VoiceAvatarsPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const members = arrVal<VoiceAvatarMember>(state, 'members')

  const [simulated, setSimulated] = useState<string[]>([])
  const pushed = useRef(new Map<string, boolean>())
  const resetOnUnmount = useEffectEvent(() => {
    if (Array.from(pushed.current.values()).some(Boolean))
      sendAction({ type: 'RESET_ALL_SPEAKING' })
  })
  useLayoutEffect(() => () => resetOnUnmount(), [])
  function publish(id: string, speaking: boolean, level = 0) {
    pushed.current.set(id, speaking)
    sendAction({ type: 'SPEAKING_STATE', memberId: id, speaking, level })
  }
  const mic = useVoiceAvatarsMic(numVal(state, 'vadThreshold', 12), ({ speaking, level }) => {
    for (const member of members) {
      if (!member.bindMic || simulated.includes(member.id)) continue
      if (speaking || pushed.current.get(member.id)) publish(member.id, speaking, level)
    }
  })
  function toggleSimulated(id: string) {
    const speaking = !simulated.includes(id)
    setSimulated(speaking ? [...simulated, id] : simulated.filter((item) => item !== id))
    publish(id, speaking, speaking ? 65 : 0)
  }
  function reset() {
    setSimulated([])
    pushed.current.clear()
    sendAction({ type: 'RESET_ALL_SPEAKING' })
  }

  const updateMember = (idx: number, patch: Partial<VoiceAvatarMember>) => {
    const member = members[idx]!
    if (patch.bindMic === false && !simulated.includes(member.id) && pushed.current.get(member.id))
      publish(member.id, false)
    patchState({
      members: members.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    })
  }

  return (
    <div className="space-y-4">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={mic.active ? 'destructive' : 'outline'}
            onClick={mic.toggle}
          >
            {mic.active ? <MicOff /> : <Mic />}
            {mic.active ? '停止麦克风' : '启用本机麦克风'}
          </Button>
          <Button
            variant="outline"
            onClick={reset}
          >
            清除发言状态
          </Button>
          <span role="status">
            {mic.active && (mic.level === undefined ? '等待麦克风' : `音量 ${mic.level}%`)}
          </span>
        </div>
        {mic.level !== undefined && (
          <Progress
            value={mic.level}
            aria-label="麦克风音量"
          />
        )}
        {mic.error && (
          <p
            role="alert"
            className="text-xs text-destructive"
          >
            {mic.error}
          </p>
        )}
      </section>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="排列方式">
          <Select
            value={strVal(state, 'layout', 'row')}
            onValueChange={(v) => {
              if (v) patchState({ layout: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="row">横向一行 (Row)</SelectItem>
              <SelectItem value="column">纵向一列 (Column)</SelectItem>
              <SelectItem value="grid">网格排列 (Grid)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="头像裁切形状">
          <Select
            value={strVal(state, 'shape', 'circle')}
            onValueChange={(v) => {
              if (v) patchState({ shape: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="circle">正圆 (Circle)</SelectItem>
              <SelectItem value="rounded">圆角方框 (Rounded)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="视觉主题">
          <Select
            value={strVal(state, 'theme', 'minimal')}
            onValueChange={(theme) => {
              if (theme) patchState({ theme })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OBS_WIDGET_THEME_OPTIONS.map(({ value, label }) => (
                <SelectItem
                  key={value}
                  value={value}
                >
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily', '')}
            onChange={(v) => patchState({ fontFamily: v })}
          />
        </FormField>
        <FormField label="头像尺寸 (px)">
          <NumberField
            value={numVal(state, 'avatarSize', 78)}
            min={32}
            max={180}
            step={2}
            onValueChange={(v) => patchState({ avatarSize: v ?? 78 })}
          />
        </FormField>
        <FormField label="成员间距 (px)">
          <NumberField
            value={numVal(state, 'gap', 20)}
            min={4}
            max={64}
            step={2}
            onValueChange={(v) => patchState({ gap: v ?? 20 })}
          />
        </FormField>
        <FormField label="麦克风亮灯阈值">
          <NumberField
            value={numVal(state, 'vadThreshold', 12)}
            min={1}
            max={80}
            onValueChange={(v) => patchState({ vadThreshold: v ?? 12 })}
          />
        </FormField>
      </div>

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="显示成员昵称"
          variant="compact"
        >
          <Switch
            aria-label="显示成员昵称"
            checked={boolVal(state, 'showName', true)}
            onCheckedChange={(v) => patchState({ showName: v })}
          />
        </SettingRow>
        <SettingRow
          title="隐藏未发言成员"
          variant="compact"
        >
          <Switch
            aria-label="隐藏未发言成员"
            checked={boolVal(state, 'hideMuted', false)}
            onCheckedChange={(v) => patchState({ hideMuted: v })}
          />
        </SettingRow>
      </div>

      <div className="pt-2 border-t border-border/60 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            连麦成员配置 ({members.length}/8)
          </span>
          <Button
            variant="outline"
            disabled={members.length >= 8}
            onClick={() =>
              patchState({
                members: [
                  ...members,
                  {
                    id: `member-${Date.now()}`,
                    name: `嘉宾 ${members.length + 1}`,
                    avatarUrl: '',
                    accentColor: '#38bdf8',
                    bindMic: false,
                  },
                ],
              })
            }
          >
            <Plus className="w-4 h-4 mr-1" />
            添加成员
          </Button>
        </div>

        <div className="space-y-2">
          {members.map((member, idx) => (
            <div
              key={member.id}
              className="rounded-lg border border-border/70 p-2.5 space-y-2"
            >
              <div className="flex items-center gap-2">
                <Input
                  className="flex-1"
                  value={member.name}
                  placeholder="昵称"
                  onChange={(e) => updateMember(idx, { name: e.target.value })}
                />
                <ColorPicker
                  value={member.accentColor || '#38bdf8'}
                  onChange={(v) => updateMember(idx, { accentColor: v })}
                />
                <div className="flex items-center gap-1.5 px-1">
                  <Switch
                    aria-label={`绑定本机麦克风 ${member.name}`}
                    checked={Boolean(member.bindMic)}
                    onCheckedChange={(v) => updateMember(idx, { bindMic: v })}
                  />
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    绑定本地麦
                  </span>
                </div>
                <Button
                  variant="outline"
                  aria-pressed={simulated.includes(member.id)}
                  onClick={() => toggleSimulated(member.id)}
                >
                  <Volume2 />
                  {simulated.includes(member.id)
                    ? `停止模拟发言 ${member.name}`
                    : `模拟发言 ${member.name}`}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={members.length <= 1}
                  onClick={() => {
                    if (pushed.current.get(member.id)) publish(member.id, false)
                    setSimulated(simulated.filter((id) => id !== member.id))
                    patchState({ members: members.filter((item) => item.id !== member.id) })
                  }}
                >
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
              <Input
                value={member.avatarUrl}
                placeholder="头像图片 URL（留空显示首字头像）"
                onChange={(e) => updateMember(idx, { avatarUrl: e.target.value })}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
