import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  Button,
  ConfirmHost,
  CopyButton,
  confirm,
  DraftSaveBar,
  FormField,
  GoogleFontPicker,
  Input,
  OverlaySurface,
  PageHeader,
  SettingRow,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TooltipProvider,
} from './index'

afterEach(() => {
  cleanup()
})

describe('@vtsuru/ui core components', () => {
  it('renders compact Button, FormField, and SettingRow with error/description semantics', () => {
    render(
      <div>
        <FormField
          label="房间号"
          extra="必填"
          error="房间号无效"
          required
        >
          <Input placeholder="输入房间号" />
        </FormField>
        <SettingRow
          title="开启弹幕播报"
          description="收到礼物时自动播报"
          variant="card"
        >
          <Switch aria-label="开启弹幕播报" />
        </SettingRow>
        <Button variant="brand">保存设置</Button>
      </div>,
    )

    expect(screen.getByText('房间号')).toBeTruthy()
    expect(screen.getByText('房间号无效')).toBeTruthy()
    expect(screen.getByText('开启弹幕播报')).toBeTruthy()
    expect(screen.getByRole('button', { name: '保存设置' })).toBeTruthy()
  })

  it('switches Tabs panels on trigger click', () => {
    render(
      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">基础</TabsTrigger>
          <TabsTrigger value="advanced">高级</TabsTrigger>
        </TabsList>
        <TabsContent value="general">基础内容</TabsContent>
        <TabsContent value="advanced">高级内容</TabsContent>
      </Tabs>,
    )

    expect(screen.getByText('基础内容')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: '高级' }))
    expect(screen.getByText('高级内容')).toBeTruthy()
  })

  it('passes through children in SimpleTooltip when content is empty', () => {
    render(
      <TooltipProvider>
        <SimpleTooltip content="">
          <Button>无提示按钮</Button>
        </SimpleTooltip>
      </TooltipProvider>,
    )
    expect(screen.getByRole('button', { name: '无提示按钮' })).toBeTruthy()
  })

  it('resolves imperative confirm() dialog promise on confirm click', async () => {
    render(<ConfirmHost />)
    const promise = confirm({
      title: '确认重置配置？',
      description: '重置后不可撤销',
      confirmText: '确认重置',
      destructive: true,
    })

    const confirmBtn = await screen.findByRole('button', { name: '确认重置' })
    fireEvent.click(confirmBtn)

    await waitFor(async () => {
      expect(await promise).toBe(true)
    })
  })

  it('handles Switch toggle callbacks cleanly', () => {
    const onCheckedChange = vi.fn()
    render(
      <Switch
        aria-label="自动重连"
        onCheckedChange={onCheckedChange}
      />,
    )
    fireEvent.click(screen.getByRole('switch', { name: '自动重连' }))
    expect(onCheckedChange).toHaveBeenCalledTimes(1)
  })

  it('renders SurfaceCard, StatMetric, OverlaySurface, CopyButton and GoogleFontPicker', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    const onFontChange = vi.fn()

    render(
      <TooltipProvider>
        <SurfaceCard>
          <StatMetric
            label="歌曲数"
            value={128}
            hint="本周新增 5"
          />
          <OverlaySurface overlayStyle="glass">透明叠加面板</OverlaySurface>
          <CopyButton
            text="点歌 晴天"
            label="复制点歌"
          />
          <GoogleFontPicker
            value=""
            onChange={onFontChange}
          />
        </SurfaceCard>
      </TooltipProvider>,
    )

    expect(screen.getByText('歌曲数')).toBeTruthy()
    expect(screen.getByText('128')).toBeTruthy()
    expect(screen.getByText('透明叠加面板')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '复制点歌' }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('点歌 晴天')
    })

    fireEvent.click(screen.getByRole('button', { name: '跟随默认字体' }))
    const option = await screen.findByRole('button', { name: 'Noto Sans SC' })
    fireEvent.click(option)
    expect(onFontChange).toHaveBeenCalledWith('Noto Sans SC')
  })

  it('renders PageHeader, StatusBadge, and DraftSaveBar save/reset actions', () => {
    const onSave = vi.fn()
    const onReset = vi.fn()
    render(
      <div>
        <PageHeader
          title="点播配置"
          description="管理直播间弹幕点播规则"
          badge={<StatusBadge tone="success">已开启</StatusBadge>}
        />
        <DraftSaveBar
          isDirty
          onSave={onSave}
          onReset={onReset}
        />
      </div>,
    )

    expect(screen.getByText('点播配置')).toBeTruthy()
    expect(screen.getByText('已开启')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '撤销更改' }))
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }))
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledTimes(1)
  })
})
