import { Button, Popconfirm, toast } from '@vtsuru/ui'
import { useState } from 'react'

import type { OpenLiveLegacyImport as LegacyImport } from './openLivePersistence'
import type { OpenLiveScope } from './openLiveScope'

interface OpenLiveLegacyImportProps {
  legacy: LegacyImport
  scope: OpenLiveScope | null
  anchorName: string
}

export function OpenLiveLegacyImport({ legacy, scope, anchorName }: OpenLiveLegacyImportProps) {
  const [, refresh] = useState(0)
  if (!scope || !legacy.available()) return null

  const target = scope === 'demo' ? '本地演示' : anchorName || '当前已验证主播'
  return (
    <Popconfirm
      title="导入旧版数据"
      description={`旧版数据没有记录归属。请确认数据属于「${target}」。导入仅填充当前范围尚未保存的数据，原数据会保留。`}
      confirmText="确认导入"
      onConfirm={() => {
        if (legacy.restore()) toast.success('已导入旧版数据')
        else toast.error('没有可导入的数据，或浏览器存储不可用')
        refresh((value) => value + 1)
      }}
    >
      <Button variant="outline">导入旧版数据</Button>
    </Popconfirm>
  )
}
