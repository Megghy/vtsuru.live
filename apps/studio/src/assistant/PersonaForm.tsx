import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { AssistantPersonaDto } from '@vtsuru/api/generated'
import { getApiAssistantPersona, postApiAssistantPersona } from '@vtsuru/api/generated/assistant'
import { Button, FormField, Input, Spin, Textarea, toast } from '@vtsuru/ui'
import { useId, useState } from 'react'

import { assistantKey } from './useAssistantChat'

const fields = [
  ['style', '表达风格'],
  ['fanTitle', '粉丝称呼'],
  ['catchphrases', '常用口癖'],
  ['taboos', '表达禁忌'],
  ['signature', '结尾签名'],
  ['customNotes', '其他长期偏好'],
] as const

export function PersonaForm({ scope, onClose }: { scope: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const personaKey = [...assistantKey(scope), 'persona'] as const
  const query = useQuery({
    queryKey: personaKey,
    queryFn: async ({ signal }) => unwrapOk(await getApiAssistantPersona({ signal })),
  })
  const [draft, setDraft] = useState<Partial<AssistantPersonaDto>>({})
  const formId = useId()
  const save = useMutation({
    mutationFn: async (persona: AssistantPersonaDto) =>
      unwrapOk(await postApiAssistantPersona(persona)),
    onSuccess: (persona) => {
      queryClient.setQueryData(personaKey, persona)
      toast.success('已保存人设偏好')
      onClose()
    },
    onError: (error) => toast.error(error.message),
  })
  if (query.isPending) return <Spin label="正在读取人设偏好" />
  if (query.isError)
    return (
      <div
        role="alert"
        className="space-y-2"
      >
        <p>{query.error.message}</p>
        <Button onClick={() => void query.refetch()}>重新读取</Button>
      </div>
    )
  const value = { ...query.data, ...draft }
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate(value)
      }}
    >
      {fields.map(([key, label]) => {
        const Control = key === 'customNotes' ? Textarea : Input
        const id = `${formId}-${key}`
        return (
          <FormField
            key={key}
            label={label}
            htmlFor={id}
          >
            <Control
              id={id}
              value={value[key]}
              disabled={save.isPending}
              onChange={(event) =>
                setDraft((current) => ({ ...current, [key]: event.target.value }))
              }
            />
          </FormField>
        )
      })}
      <Button
        type="submit"
        variant="brand"
        disabled={save.isPending}
      >
        保存人设偏好
      </Button>
    </form>
  )
}
