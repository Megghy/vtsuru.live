import {
  Checkbox,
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
  Textarea,
} from '@vtsuru/ui'
import { useId } from 'react'

import { TriggerType, type TriggerConfig } from './types'

interface FieldProps {
  config: TriggerConfig
  onChange: (patch: Partial<TriggerConfig>) => void
}

function TriggerSelect<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string
  value: T
  choices: ReadonlyArray<readonly [T, string]>
  onChange: (value: T) => void
}) {
  return (
    <FormField label={label}>
      <Select
        value={value}
        onValueChange={(next) => {
          if (next !== null) onChange(next)
        }}
      >
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {choices.map(([key, name]) => (
            <SelectItem
              key={key}
              value={key}
            >
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  )
}

function ListField({
  label,
  values,
  onChange,
}: {
  label: string
  values: ReadonlyArray<number | string>
  onChange: (values: string[]) => void
}) {
  const id = useId()
  return (
    <FormField
      label={label}
      htmlFor={id}
      description="使用逗号分隔多个值"
    >
      <Input
        id={id}
        defaultValue={values.join(', ')}
        onBlur={(event) => {
          onChange([
            ...new Set(
              event.target.value
                .split(/[,，]/)
                .map((value) => value.trim())
                .filter(Boolean),
            ),
          ])
        }}
      />
    </FormField>
  )
}

function MatchFields({ config, onChange }: FieldProps) {
  const choices = [
    ['contains', '包含'],
    ['full', '完全匹配'],
    ['regex', '正则表达式'],
  ] as const
  return (
    <>
      <ListField
        label="触发关键词"
        values={config.keywords ?? []}
        onChange={(keywords) => onChange({ keywords })}
      />
      <TriggerSelect
        label="关键词匹配方式"
        value={config.keywordMatchType ?? 'contains'}
        choices={choices}
        onChange={(keywordMatchType) => onChange({ keywordMatchType })}
      />
      <ListField
        label="排除关键词"
        values={config.blockwords ?? []}
        onChange={(blockwords) => onChange({ blockwords })}
      />
      <TriggerSelect
        label="排除词匹配方式"
        value={config.blockwordMatchType ?? 'contains'}
        choices={choices}
        onChange={(blockwordMatchType) => onChange({ blockwordMatchType })}
      />
    </>
  )
}

const listModes = [
  ['none', '全部'],
  ['whitelist', '仅指定名单'],
  ['blacklist', '排除指定名单'],
] as const
const giftModes = [...listModes, ['free', '仅免费礼物'], ['value', '最低金额']] as const
const enterModes = [...listModes, ['guard', '仅大航海'], ['medal', '最低粉丝牌等级']] as const

function GiftAndEnterFields({
  type,
  config,
  onChange,
}: FieldProps & { type: TriggerType.GIFT | TriggerType.ENTER }) {
  const gift = type === TriggerType.GIFT
  const modes = gift ? giftModes : enterModes
  const mode = modes.find(([value]) => value === config.filterMode)?.[0] ?? 'none'
  return (
    <>
      <TriggerSelect
        label={gift ? '礼物筛选' : '入场筛选'}
        value={mode}
        choices={modes}
        onChange={(filterMode) => onChange({ filterMode })}
      />
      {(mode === 'whitelist' || mode === 'blacklist') && (
        <ListField
          label={gift ? '礼物名称' : '观众昵称'}
          values={config.filterGiftNames ?? []}
          onChange={(filterGiftNames) => onChange({ filterGiftNames })}
        />
      )}
      {mode === 'value' && (
        <FormField label="最低礼物金额（元）">
          <NumberField
            aria-label="最低礼物金额（元）"
            min={0}
            step={0.1}
            value={config.minValue ?? 0}
            onValueChange={(value) => onChange({ minValue: value ?? undefined })}
          />
        </FormField>
      )}
      {mode === 'medal' && (
        <FormField label="最低粉丝牌等级">
          <NumberField
            aria-label="最低粉丝牌等级"
            min={1}
            value={config.enterMedalMinLevel ?? 1}
            onValueChange={(value) => onChange({ enterMedalMinLevel: value ?? undefined })}
          />
        </FormField>
      )}
    </>
  )
}

function PriceFields({ config, onChange }: FieldProps) {
  return (
    <>
      <TriggerSelect
        label="醒目留言筛选"
        value={config.scFilterMode ?? 'none'}
        choices={[
          ['none', '全部'],
          ['price', '金额范围'],
        ]}
        onChange={(scFilterMode) => onChange({ scFilterMode })}
      />
      {config.scFilterMode === 'price' && (
        <>
          <FormField label="最低金额（元）">
            <NumberField
              aria-label="最低金额（元）"
              min={0}
              value={config.scMinPrice ?? null}
              onValueChange={(value) => onChange({ scMinPrice: value ?? undefined })}
            />
          </FormField>
          <FormField label="最高金额（元）">
            <NumberField
              aria-label="最高金额（元）"
              min={config.scMinPrice ?? 0}
              value={config.scMaxPrice ?? null}
              onValueChange={(value) => onChange({ scMaxPrice: value ?? undefined })}
            />
          </FormField>
        </>
      )}
    </>
  )
}

function ScheduleFields({ config, onChange }: FieldProps) {
  return (
    <>
      <SettingRow
        title="使用分类全局定时器"
        variant="line"
      >
        <Switch
          aria-label="使用分类全局定时器"
          checked={config.useGlobalTimer !== false}
          onCheckedChange={(useGlobalTimer) => onChange({ useGlobalTimer })}
        />
      </SettingRow>
      {config.useGlobalTimer === false && (
        <FormField label="触发间隔（秒）">
          <NumberField
            aria-label="触发间隔（秒）"
            min={10}
            max={86400}
            value={config.intervalSeconds ?? 300}
            onValueChange={(value) => onChange({ intervalSeconds: value ?? undefined })}
          />
        </FormField>
      )}
      <TriggerSelect
        label="多行模板顺序"
        value={config.schedulingMode ?? 'random'}
        choices={[
          ['random', '随机'],
          ['sequential', '顺序'],
        ]}
        onChange={(schedulingMode) => onChange({ schedulingMode })}
      />
    </>
  )
}

function PointFields({ config, onChange }: FieldProps) {
  return (
    <>
      <ListField
        label="指定商品 ID"
        values={config.pointGoodsIds ?? []}
        onChange={(values) =>
          onChange({
            pointGoodsIds: values
              .map(Number)
              .filter((value) => Number.isSafeInteger(value) && value > 0),
          })
        }
      />
      <ListField
        label="商品名称关键词"
        values={config.pointGoodsNameKeywords ?? []}
        onChange={(pointGoodsNameKeywords) => onChange({ pointGoodsNameKeywords })}
      />
      <SettingRow
        title="包括免费兑换"
        variant="line"
      >
        <Switch
          aria-label="包括免费兑换"
          checked={config.pointIncludeFree !== false}
          onCheckedChange={(pointIncludeFree) => onChange({ pointIncludeFree })}
        />
      </SettingRow>
    </>
  )
}

const guardLevels = [
  [1, '总督'],
  [2, '提督'],
  [3, '舰长'],
] as const

function GuardFields({ config, onChange }: FieldProps) {
  const groups = config.giftCodes ?? []
  return (
    <>
      <FormField
        label="大航海等级"
        description="未选择时接受所有等级"
      >
        {guardLevels.map(([level, name]) => (
          <label
            key={level}
            className="flex items-center gap-2"
          >
            <Checkbox
              checked={config.guardLevels?.includes(level) ?? false}
              onCheckedChange={(checked) => {
                const selected = new Set(config.guardLevels)
                if (checked) selected.add(level)
                else selected.delete(level)
                onChange({ guardLevels: [...selected] })
              }}
            />
            {name}
          </label>
        ))}
      </FormField>
      <SettingRow
        title="私信发送成功后移除礼品码"
        variant="line"
      >
        <Switch
          aria-label="私信发送成功后移除礼品码"
          checked={config.consumeGiftCode ?? false}
          onCheckedChange={(consumeGiftCode) => onChange({ consumeGiftCode })}
        />
      </SettingRow>
      <div className="grid gap-2 sm:grid-cols-2">
        {([...guardLevels, [0, '通用']] as const).map(([level, name]) => (
          <FormField
            key={level}
            label={`${name}礼品码`}
            description="每行一个，可在私信中使用 {{guard.giftCode}}"
          >
            <Textarea
              aria-label={`${name}礼品码`}
              key={JSON.stringify(groups.find((group) => group.level === level)?.codes ?? [])}
              defaultValue={groups.find((group) => group.level === level)?.codes.join('\n') ?? ''}
              rows={2}
              onBlur={(event) => {
                const codes = [
                  ...new Set(
                    event.target.value
                      .split(/\r?\n/)
                      .map((value) => value.trim())
                      .filter(Boolean),
                  ),
                ]
                const previous = groups.find((group) => group.level === level)?.codes ?? []
                if (codes.join('\n') === previous.join('\n')) return
                onChange({
                  giftCodes: [...groups.filter((group) => group.level !== level), { level, codes }],
                })
              }}
            />
          </FormField>
        ))}
      </div>
    </>
  )
}

export function TriggerNodeFields({ type, config, onChange }: FieldProps & { type: TriggerType }) {
  switch (type) {
    case TriggerType.DANMAKU:
      return (
        <MatchFields
          config={config}
          onChange={onChange}
        />
      )
    case TriggerType.GIFT:
    case TriggerType.ENTER:
      return (
        <GiftAndEnterFields
          key={type}
          type={type}
          config={config}
          onChange={onChange}
        />
      )
    case TriggerType.GUARD:
      return (
        <GuardFields
          config={config}
          onChange={onChange}
        />
      )
    case TriggerType.SUPER_CHAT:
      return (
        <PriceFields
          config={config}
          onChange={onChange}
        />
      )
    case TriggerType.SCHEDULED:
      return (
        <ScheduleFields
          config={config}
          onChange={onChange}
        />
      )
    case TriggerType.POINT_REDEEM:
      return (
        <PointFields
          config={config}
          onChange={onChange}
        />
      )
    default:
      return null
  }
}
