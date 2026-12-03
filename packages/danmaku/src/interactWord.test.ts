import { describe, expect, it } from 'vitest'
import { Writer } from 'protobufjs/minimal.js'

import { normalizeRawDanmakuPacket } from './emitter'

const timestamp = 1_700_000_000

function interactionPacket(type: number) {
  const writer = Writer.create()
    .uint32(8).uint64(42)
    .uint32(40).uint64(type)
    .uint32(56).uint64(timestamp)
    .uint32(74).fork().uint32(16).uint64(12).uint32(26).string('星星').uint32(64).uint64(1).ldelim()
    .uint32(128).uint64(3)
    .uint32(178).fork().uint32(18).fork().uint32(10).string('观众甲').uint32(18).string('https://example.test/avatar').ldelim().ldelim()
  return { cmd: 'INTERACT_WORD_V2', data: { pb: Buffer.from(writer.finish()).toString('base64') } }
}

describe('direct interaction packets', () => {
  it.each([[1, 'enter'], [2, 'follow'], [4, 'follow'], [5, 'follow'], [3, undefined], [0, undefined]])(
    'classifies subtype %i as %s for both encodings', (type, kind) => {
      const json = { cmd: 'INTERACT_WORD', data: { uid: 42, uname: '观众甲', msg_type: type, timestamp } }
      const v1 = normalizeRawDanmakuPacket(json, 123)
      const v2 = normalizeRawDanmakuPacket(interactionPacket(type), 123)
      expect(v1?.kind).toBe(kind)
      expect(v2?.kind).toBe(kind)
      if (kind) {
        expect(v2?.id).toBe(v1?.id)
        expect(v2).toMatchObject({ roomId: 123, uid: 42, uname: '观众甲', timestamp: timestamp * 1000,
          uface: 'https://example.test/avatar', guardLevel: 3, fansMedalLevel: 12, fansMedalName: '星星', fansMedalWearing: true })
      }
    },
  )

  it.each(['!', 'KgI=', 'sgo='])('ignores malformed protobuf input %s', (pb) => {
    expect(normalizeRawDanmakuPacket({ cmd: 'INTERACT_WORD_V2', data: { pb } })).toBeNull()
  })
})
