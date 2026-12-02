import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  Button,
  ConfirmHost,
  confirm,
  FormField,
  Input,
  SettingRow,
  SimpleTooltip,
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
})
