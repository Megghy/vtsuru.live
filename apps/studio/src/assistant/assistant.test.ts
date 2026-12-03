import { describe, expect, it } from 'vitest'

import { readAssistantEvents, type AssistantStreamEvent } from './api'
import { accumulateReply, proposalPermissions } from './model'

async function decodeSse(text: string) {
  const bytes = new TextEncoder().encode(text)
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  })
  const result: AssistantStreamEvent[] = []
  for await (const event of readAssistantEvents(stream)) result.push(event)
  return result
}

describe('assistant streaming and review', () => {
  it('decodes split UTF-8, mixed SSE framing, and the final frame without a blank line', async () => {
    await expect(
      decodeSse(
        ': heartbeat\r\n\r\ndata: {"type":"text",\r\ndata: "delta":"你好"}\r\n\r\n' +
          'data: {"type":"reasoning","delta":"核对"}\n\n' +
          'data: {"type":"done","conversationId":1,"messageId":2,"userMessageId":3}',
      ),
    ).resolves.toEqual([
      { type: 'text', delta: '你好' },
      { type: 'reasoning', delta: '核对' },
      { type: 'done', conversationId: 1, messageId: 2, userMessageId: 3 },
    ])
  })

  it('merges reasoning fragments and updates tool status without duplicating tool rows', () => {
    const tool = { id: 'one', name: 'read', title: '读取配置', status: 'running', time: 0 }
    const events = [
      { type: 'reasoning', delta: '读取' },
      { type: 'reasoning', delta: '配置' },
      { type: 'tool', tool },
      { type: 'tool', tool: { ...tool, status: 'completed' } },
      { type: 'text', delta: '已读取。' },
    ] as const
    const reply = events.reduce<Parameters<typeof accumulateReply>[0]>(accumulateReply, {
      text: '',
    })
    expect(reply).toMatchObject({
      text: '已读取。',
      process: [{ text: '读取配置' }, { tool: { status: 'completed' } }],
    })
  })

  it('exposes only operations supported by the server proposal state', () => {
    expect(proposalPermissions('requires_confirmation', false)).toEqual({
      review: true,
      edit: true,
      cancelSchedule: false,
      rollback: false,
    })
    expect(proposalPermissions('scheduled', true)).toEqual({
      review: true,
      edit: false,
      cancelSchedule: true,
      rollback: false,
    })
    expect(proposalPermissions('completed', true)).toEqual({
      review: false,
      edit: false,
      cancelSchedule: false,
      rollback: true,
    })
    expect(proposalPermissions('unknown', true)).toEqual({
      review: false,
      edit: false,
      cancelSchedule: false,
      rollback: false,
    })
  })
})
