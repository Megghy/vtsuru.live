import {
  executeObsWidgetAction,
  getObsWidgetActionOption,
  type ObsWidgetActionId,
  type ObsWidgetActionResult,
  type SupportedObsWidgetComponent,
} from '@/apps/obs-store/actions/obsWidgetActions'

import type { ActionStepConfig } from '../types'

export async function executeObsWidgetAutoAction(
  cfg: ActionStepConfig,
  renderTemplate?: (raw: string) => string,
): Promise<ObsWidgetActionResult> {
  const actionMeta = getObsWidgetActionOption(cfg.obsWidgetActionId)
  if (!actionMeta) {
    throw new Error('尚未选择有效的 OBS 组件动作')
  }

  const render = (val?: string) => {
    const raw = val?.trim() ?? ''
    if (!raw) return ''
    return renderTemplate ? renderTemplate(raw) : raw
  }

  return executeObsWidgetAction({
    componentId: (cfg.obsWidgetComponent as SupportedObsWidgetComponent) || actionMeta.componentId,
    channelId: cfg.obsWidgetChannel?.trim() || 'default',
    actionId: actionMeta.id as ObsWidgetActionId,
    amount: cfg.obsWidgetAmount,
    label: render(cfg.obsWidgetLabel),
    alertKind: cfg.obsWidgetAlertKind,
    alertUser: render(cfg.obsWidgetAlertUser),
    alertExtra: render(cfg.obsWidgetAlertExtra),
  })
}
