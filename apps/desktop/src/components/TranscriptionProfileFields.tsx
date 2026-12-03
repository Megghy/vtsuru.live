import { Button, FormField, Input, Textarea, toast } from '@vtsuru/ui'
import { Save } from 'lucide-react'
import { useId, useState } from 'react'

import { validateProfile, type TranscriptionProfile } from '../transcription/settings'

export function TranscriptionProfileFields({
  profile,
  disabled,
  onSave,
}: {
  profile: TranscriptionProfile
  disabled: boolean
  onSave: (profile: TranscriptionProfile) => Promise<void>
}) {
  const [draft, setDraft] = useState(profile)
  const [hotwords, setHotwords] = useState(profile.hotwords.join('\n'))
  const [saving, setSaving] = useState(false)
  const id = useId()
  const field = (label: string, value: string, change: (value: string) => void, secret = false) => (
    <FormField
      label={label}
      htmlFor={`${id}-${label}`}
    >
      <Input
        id={`${id}-${label}`}
        type={secret ? 'password' : 'text'}
        value={value}
        disabled={disabled || saving}
        onChange={(event) => change(event.target.value)}
      />
    </FormField>
  )

  async function save() {
    setSaving(true)
    try {
      const next = {
        ...draft,
        name: draft.name.trim(),
        hotwords: [
          ...new Set(
            hotwords
              .split(/[,，\n]/)
              .map((word) => word.trim())
              .filter(Boolean),
          ),
        ],
      }
      if (!next.name) throw new Error('请填写配置名称')
      validateProfile(next)
      await onSave(next)
      toast.success('配置已保存')
    } catch (error) {
      toast.error(String(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {field('配置名称', draft.name, (name) => setDraft({ ...draft, name }))}
      {field('识别语言', draft.language, (language) => setDraft({ ...draft, language }))}
      {draft.provider === 'tencent' ? (
        <>
          {field('App ID', draft.appId, (appId) => setDraft({ ...draft, appId }))}
          {field('Secret ID', draft.secretId, (secretId) => setDraft({ ...draft, secretId }), true)}
          {field(
            'Secret Key',
            draft.secretKey,
            (secretKey) => setDraft({ ...draft, secretKey }),
            true,
          )}
          {field('识别模型', draft.engineModelType, (engineModelType) =>
            setDraft({ ...draft, engineModelType }),
          )}
        </>
      ) : (
        <>
          {field('API Key', draft.apiKey, (apiKey) => setDraft({ ...draft, apiKey }), true)}
          {field('识别模型', draft.model, (model) => setDraft({ ...draft, model }))}
          {field('服务地址', draft.baseUrl, (baseUrl) => setDraft({ ...draft, baseUrl }))}
        </>
      )}
      <FormField
        label="热词"
        htmlFor={`${id}-hotwords`}
      >
        <Textarea
          id={`${id}-hotwords`}
          value={hotwords}
          disabled={disabled || saving}
          onChange={(event) => setHotwords(event.target.value)}
        />
      </FormField>
      <Button
        className="self-start"
        disabled={disabled || saving}
        onClick={() => void save()}
      >
        <Save />
        保存配置
      </Button>
    </>
  )
}
