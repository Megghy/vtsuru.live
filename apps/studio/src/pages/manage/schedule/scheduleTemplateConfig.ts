import { queryOptions } from '@tanstack/react-query'
import { getDefaultApiEndpoints, unwrapOk } from '@vtsuru/api'
import { getApiUserConfigGet } from '@vtsuru/api/generated/config'
import { asRecord } from '@vtsuru/shared'
import { scheduleConfigName, type ScheduleTemplateId } from '@vtsuru/ui/schedule'

import { withAsParam } from '../../../auth/account'

export function resolveScheduleAsset(path: string): string {
  return path ? getDefaultApiEndpoints().resolveFileUrl(path) : ''
}

export function scheduleTemplateConfigOptions(
  template: ScheduleTemplateId,
  accountId: number | undefined,
  isDemo: boolean,
) {
  const name = scheduleConfigName(template)
  return queryOptions({
    queryKey: ['schedule', 'template-config', accountId, name, isDemo],
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      if (!name || isDemo) return {}
      const response = await getApiUserConfigGet({ name }, { ...withAsParam(), signal })
      if (response.code === 404) return {}
      const config = unwrapOk(response, '日程模板配置加载失败')
      return asRecord(config ? JSON.parse(config) : null)
    },
  })
}

type Field = { key: string; label: string } & (
  | { type: 'text' | 'color'; initial: string; opacity?: number }
  | { type: 'switch'; initial: boolean }
  | { type: 'select'; initial: string; options: { value: string; label: string }[] }
  | { type: 'image' | 'decorations' }
)

function text(key: string, label: string, initial: string): Field {
  return { type: 'text', key, label, initial }
}

function color(key: string, label: string, initial: string, opacity = 1): Field {
  return { type: 'color', key, label, initial, opacity }
}

function toggle(key: string, label: string, initial: boolean): Field {
  return { type: 'switch', key, label, initial }
}

function image(key: string, label: string): Field {
  return { type: 'image', key, label }
}

function select(key: string, label: string, options: [string, string][]): Field {
  return {
    type: 'select',
    key,
    label,
    initial: options[0]![0],
    options: options.map(([value, label]) => ({ value, label })),
  }
}

export const scheduleTemplateFields: Record<ScheduleTemplateId, readonly Field[]> = {
  default: [],
  pinky: [
    text('heading', '标题', 'SCHEDULE'),
    color('accentColor', '强调色', '#dba2a2'),
    image('backgroundFile', '背景图片'),
    image('portraitFile', '角色立绘'),
    toggle('showAvatar', '未上传立绘时显示头像', true),
  ],
  magazine: [
    text('heading', '刊头标题', '本周放送特刊'),
    color('accentColor', '印刷强调色', '#b12f26'),
    image('backgroundFile', '背景图片'),
    image('portraitFile', '封面照片'),
    toggle('showAvatar', '未上传照片时使用头像', false),
  ],
  kawaii: [
    text('heading', '手帐标题', 'WEEKLY LIVE NOTE'),
    color('accentColor', '主色', '#ee779e'),
    color('sheetColor', '纸张底色', '#fff9fa', 0.9),
    image('backgroundFile', '背景图片'),
    image('portraitFile', '角色贴纸'),
    select('portraitPosition', '贴纸位置', [
      ['right', '右侧'],
      ['left', '左侧'],
    ]),
    toggle('showAvatar', '显示主播头像', true),
    { type: 'decorations', key: 'decorativeFile', label: '自由装饰' },
  ],
  neon: [
    text('heading', '主标题', 'BROADCAST CONTROL'),
    color('signalColor', '信号强调色', '#b4ff3e'),
    image('backgroundFile', '控制台表面'),
    image('portraitFile', '频道识别图'),
    toggle('showAvatar', '未上传识别图时显示头像', false),
  ],
  liveposter: [
    text('heading', '海报标题', 'LIVE'),
    text('subheading', '海报副标题', 'WEEKLY TOUR'),
    color('accentColor', '套印主色', '#cd2b2d'),
    color('accentColor2', '纸张强调色', '#f6dd9d'),
    image('backgroundFile', '纸张底图'),
    image('portraitFile', '主视觉立绘'),
    toggle('showAvatar', '无立绘时显示头像', false),
    toggle('halftone', '立绘单色印刷感', true),
  ],
  prismstage: [
    text('heading', '历笺标题', '七曜物候'),
    color('goldColor', '金箔色', '#d5a94c'),
    color('sealColor', '朱印色', '#be4337'),
    image('backgroundFile', '和纸背景'),
  ],
  kinari: [
    text('heading', '布告栏标题', '日和町放送便り'),
    color('accentColor', '柿色', '#e05c39'),
    color('indigoColor', '群青色', '#23435e'),
    image('backgroundFile', '背景图片'),
  ],
  retrodesktop: [
    text('windowTitle', '窗口标题', 'Schedule.exe'),
    select('desktopStyle', '桌面背景', [
      ['teal', 'Windows 蓝绿色'],
      ['checker', '粉黑棋盘格'],
    ]),
    select('titleBarStyle', '标题栏', [
      ['classic', '经典深蓝'],
      ['pink', '紫粉渐变'],
    ]),
  ],
  timegrid: [
    text('heading', '主标题', '时序周历 · TimeGrid'),
    text('subheading', '副标题', '按周排期与每日开播时段一览'),
    color('accentColor', '主题色', '#10b981'),
    image('backgroundFile', '背景图'),
    toggle('autoFocusActiveTime', '聚焦开播时段', true),
    toggle('showNowIndicator', '显示当前时刻指示线', true),
  ],
}
