import { describe, expect, it } from 'vitest'

import { QueryRequestError } from '@/api/query'
import { formatUserError, getUserErrorMessage, isSafeUserErrorMessage } from '@/shared/utils/userError'

describe('userError', () => {
  it('映射 QueryRequestError 到可读中文提示', () => {
    expect(getUserErrorMessage(new QueryRequestError('timeout', '请求超时'))).toBe('请求超时，请稍后重试')
    expect(getUserErrorMessage(new QueryRequestError('aborted', '请求已取消'))).toBe('请求已取消')
    expect(getUserErrorMessage(new QueryRequestError('network', '网络请求失败'))).toBe('网络请求失败，请检查网络后重试')
    expect(getUserErrorMessage(new QueryRequestError('network', '请求失败 (502)'), '加载失败')).toBe('服务暂时不可用，请稍后重试')
    expect(getUserErrorMessage(new QueryRequestError('network', '请求失败 (401)'), '加载失败')).toBe('登录状态已失效，请重新登录')
    expect(getUserErrorMessage(new QueryRequestError('network', '请求失败 (400)'), '加载失败')).toBe('加载失败')
  })

  it('保留安全的中文业务错误消息', () => {
    expect(getUserErrorMessage(new Error('积分不足，无法兑换'), '兑换失败')).toBe('积分不足，无法兑换')
    expect(getUserErrorMessage({ message: '该活动已截止' }, '提交失败')).toBe('该活动已截止')
    expect(isSafeUserErrorMessage('请先绑定 B 站账号')).toBe(true)
  })

  it('过滤运行时异常、纯英文报错、状态码、JSON 与堆栈', () => {
    expect(getUserErrorMessage(new TypeError('Failed to fetch'), '加载失败')).toBe('加载失败')
    expect(getUserErrorMessage(new SyntaxError('Unexpected token < in JSON'), '保存失败')).toBe('保存失败')
    expect(getUserErrorMessage(new Error('Empty 502 response'), '加载失败')).toBe('加载失败')
    expect(getUserErrorMessage(new Error('HTTP 500'), '地区数据加载失败')).toBe('地区数据加载失败')
    expect(getUserErrorMessage(new TypeError("Cannot read properties of undefined (reading '名称')"), '加载失败')).toBe('加载失败')
    expect(getUserErrorMessage(new Error('无效的API地址: https://internal.example/api'), '加载失败')).toBe('加载失败')
    expect(getUserErrorMessage(new Error('网络错误\n    at foo (bar.ts:1:1)'), '加载失败')).toBe('加载失败')
    expect(getUserErrorMessage({}, '操作失败')).toBe('操作失败')
  })

  it('formatUserError 自动拼接全角冒号并避免重复前缀', () => {
    expect(formatUserError('保存失败', new Error('名称不能为空'))).toBe('保存失败：名称不能为空')
    expect(formatUserError('保存失败', new TypeError('Failed to fetch'))).toBe('保存失败')
    expect(formatUserError('保存失败', new Error('保存失败'))).toBe('保存失败')
    expect(formatUserError('保存失败:', new Error('保存失败：已存在'))).toBe('保存失败：已存在')
  })
})
