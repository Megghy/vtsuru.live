import { usePngtuberDriver } from '../../usePngtuberDriver'
import type { ActionStepConfig } from '../types'

export async function executePngtuberConfig(cfg: ActionStepConfig) {
  const { pngtuberExpressionId, pngtuberDurationMs = 5000, pngtuberChannel = 'default' } = cfg
  if (!pngtuberExpressionId?.trim()) throw new Error('请指定 PNGtuber 表情 ID')
  await usePngtuberDriver().switchExpression(
    pngtuberExpressionId.trim(),
    pngtuberDurationMs ?? 5000,
    pngtuberChannel.trim() || 'default',
  )
}
