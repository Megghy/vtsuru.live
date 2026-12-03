import {
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
} from '@vtsuru/ui'
import { useId } from 'react'

import { useVtsStore } from '../stores/vtsStore'
import { StandardActionFields } from './StandardActionFields'
import { ActionType, type ActionConfig } from './types'

function AccessoryField({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const accessories = useVtsStore((state) => state.accessories)
  const hasSelection = accessories.some(({ id }) => id === value)
  return (
    <FormField label="VTS 配饰">
      <Select
        value={value}
        onValueChange={(id) => onChange(id ?? '')}
      >
        <SelectTrigger aria-label="VTS 配饰">
          <SelectValue placeholder="选择已绑定的配饰" />
        </SelectTrigger>
        <SelectContent>
          {value && !hasSelection && <SelectItem value={value}>{value}</SelectItem>}
          {accessories.map(({ id, name }) => (
            <SelectItem
              key={id}
              value={id}
            >
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  )
}

export function ActionNodeFields({
  type,
  config,
  onChange,
}: {
  type: ActionType | undefined
  config: ActionConfig
  onChange: (patch: Partial<ActionConfig>) => void
}) {
  const fieldId = useId()
  switch (type) {
    case ActionType.OBS_NOTIFY:
      return (
        <>
          <FormField
            label="通知标题"
            htmlFor={fieldId + '-title'}
          >
            <Input
              id={fieldId + '-title'}
              value={config.obsNotifyTitle ?? ''}
              onChange={(event) => onChange({ obsNotifyTitle: event.target.value })}
            />
          </FormField>
          <FormField label="通知类型">
            <Select
              value={config.obsNotifyType ?? 'success'}
              onValueChange={(value) =>
                onChange({ obsNotifyType: value === 'failed' ? 'failed' : 'success' })
              }
            >
              <SelectTrigger aria-label="通知类型">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="success">成功</SelectItem>
                <SelectItem value="failed">失败</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="通知来源"
            htmlFor={fieldId + '-source'}
          >
            <Input
              id={fieldId + '-source'}
              value={config.obsNotifySource ?? ''}
              placeholder="auto-action"
              onChange={(event) => onChange({ obsNotifySource: event.target.value })}
            />
          </FormField>
        </>
      )
    case ActionType.OBS_FILTER_ENABLED:
      return (
        <>
          <FormField
            label="OBS 源名称"
            htmlFor={fieldId + '-source'}
          >
            <Input
              id={fieldId + '-source'}
              value={config.obsSourceName ?? ''}
              onChange={(event) => onChange({ obsSourceName: event.target.value })}
            />
          </FormField>
          <FormField
            label="OBS 滤镜名称"
            htmlFor={fieldId + '-filter'}
          >
            <Input
              id={fieldId + '-filter'}
              value={config.obsFilterName ?? ''}
              onChange={(event) => onChange({ obsFilterName: event.target.value })}
            />
          </FormField>
          <SettingRow
            title="启用滤镜"
            variant="line"
          >
            <Switch
              aria-label="启用滤镜"
              checked={config.obsFilterEnabled !== false}
              onCheckedChange={(value) => onChange({ obsFilterEnabled: value })}
            />
          </SettingRow>
        </>
      )
    case ActionType.VTS_ACCESSORY:
      return (
        <>
          <AccessoryField
            value={config.vtsAccessoryId ?? ''}
            onChange={(id) => onChange({ vtsAccessoryId: id })}
          />
          <SettingRow
            title="显示配饰"
            variant="line"
          >
            <Switch
              aria-label="显示配饰"
              checked={config.vtsAccessoryVisible !== false}
              onCheckedChange={(value) => onChange({ vtsAccessoryVisible: value })}
            />
          </SettingRow>
        </>
      )
    case ActionType.VTS_POST_PROCESSING:
      return (
        <>
          <SettingRow
            title="开启后处理滤镜"
            variant="line"
          >
            <Switch
              aria-label="开启后处理滤镜"
              checked={config.vtsPostProcessingEnabled !== false}
              onCheckedChange={(value) => onChange({ vtsPostProcessingEnabled: value })}
            />
          </SettingRow>
          {config.vtsPostProcessingEnabled !== false && (
            <FormField
              label="滤镜预设"
              htmlFor={fieldId + '-preset'}
            >
              <Input
                id={fieldId + '-preset'}
                value={config.vtsPostProcessingPreset ?? ''}
                onChange={(event) => onChange({ vtsPostProcessingPreset: event.target.value })}
              />
            </FormField>
          )}
          <FormField label="过渡时间（秒）">
            <NumberField
              min={0}
              step={0.1}
              value={config.vtsPostProcessingFadeTime ?? 0.3}
              onValueChange={(value) => onChange({ vtsPostProcessingFadeTime: value ?? undefined })}
            />
          </FormField>
        </>
      )
    case ActionType.PUBLISH_DYNAMIC:
      return (
        <>
          <SettingRow
            title="发布后置顶"
            variant="line"
          >
            <Switch
              aria-label="发布后置顶"
              checked={Boolean(config.dynamicPinOnPublish)}
              onCheckedChange={(value) => onChange({ dynamicPinOnPublish: value })}
            />
          </SettingRow>
          <SettingRow
            title="记为开播动态"
            variant="line"
          >
            <Switch
              aria-label="记为开播动态"
              checked={config.dynamicRecordAsLivePost !== false}
              onCheckedChange={(value) => onChange({ dynamicRecordAsLivePost: value })}
            />
          </SettingRow>
        </>
      )
    default:
      return (
        <StandardActionFields
          type={type ?? ActionType.SEND_DANMAKU}
          config={config}
          onChange={onChange}
        />
      )
  }
}
