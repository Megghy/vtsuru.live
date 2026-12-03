import type { AssistantProposalDto, EditableField } from '@vtsuru/api/generated'
import {
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@vtsuru/ui'
import { useId, useState } from 'react'

import type { ProposalAction } from './api'

function ProposalField({
  field,
  value,
  onChange,
}: {
  field: EditableField
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  let control = (
    <Input
      id={id}
      type={field.type === 'time' || field.type === 'number' ? field.type : 'text'}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
  if (field.type === 'textarea') {
    control = (
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }
  if (field.type === 'select' && field.options?.length) {
    control = (
      <Select
        items={field.options}
        value={value}
        onValueChange={(next) => onChange(next ?? '')}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {field.options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }
  return (
    <FormField
      label={field.label}
      htmlFor={id}
      description={field.before ? `原值：${field.before}` : undefined}
    >
      {control}
    </FormField>
  )
}

export function ProposalEdit({
  proposal,
  busy,
  onCancel,
  onSave,
}: {
  proposal: AssistantProposalDto
  busy: boolean
  onCancel: () => void
  onSave: (action: ProposalAction) => Promise<void>
}) {
  const [values, setValues] = useState<Record<number, Record<string, string>>>({})
  return (
    <form
      className="space-y-3 border-t border-border pt-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (busy || !Object.keys(values).length) return
        void onSave({
          kind: 'update',
          items: Object.entries(values).map(([index, value]) => ({
            index: Number(index),
            values: value,
          })),
        })
      }}
    >
      <div className="scrollbar-thin max-h-72 space-y-4 overflow-y-auto">
        {proposal.preview.map((item, index) =>
          item.fields?.length ? (
            <fieldset
              key={index}
              className="min-w-0 space-y-2"
              disabled={busy}
            >
              <legend className="font-medium">{item.title}</legend>
              {item.fields.map((field) => (
                <ProposalField
                  key={field.key}
                  field={field}
                  value={values[index]?.[field.key] ?? field.value}
                  onChange={(value) =>
                    setValues((current) => ({
                      ...current,
                      [index]: { ...current[index], [field.key]: value },
                    }))
                  }
                />
              ))}
            </fieldset>
          ) : null,
        )}
      </div>
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="brand"
          disabled={busy || !Object.keys(values).length}
        >
          保存方案修改
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={onCancel}
        >
          返回
        </Button>
      </div>
    </form>
  )
}
