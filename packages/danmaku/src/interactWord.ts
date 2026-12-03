import { Reader } from 'protobufjs/minimal.js'

type FieldDecoder = { wire: 0 | 2; decode: (reader: Reader) => unknown }

function readFields(reader: Reader, fields: Record<number, FieldDecoder>, end = reader.len) {
  const result: Record<number, unknown> = {}
  while (reader.pos < end) {
    const tag = reader.uint32()
    const number = tag >>> 3
    const wire = tag & 7
    const field = fields[number]
    if (field?.wire === wire) result[number] = field.decode(reader)
    else reader.skipType(wire, undefined, number)
  }
  if (reader.pos !== end) throw new Error('Invalid interaction packet length')
  return result
}

const int64 = { wire: 0, decode: (reader: Reader) => Number(reader.uint64()) } as const
const text = { wire: 2, decode: (reader: Reader) => reader.string() } as const

function message(fields: Record<number, FieldDecoder>): FieldDecoder {
  return {
    wire: 2,
    decode(reader) {
      const length = reader.uint32()
      return readFields(reader, fields, reader.pos + length)
    },
  }
}

const fields = {
  1: int64,
  2: text,
  5: int64,
  7: int64,
  9: message({ 2: int64, 3: text, 8: int64 }),
  16: int64,
  22: message({ 2: message({ 1: text, 2: text }) }),
}

// Read the known fields without reflection, which generates functions at runtime.
export function decodeInteractWordPacket(base64: string) {
  try {
    const reader = Reader.create(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)))
    const data = readFields(reader, fields)
    const medal = data[9] as Record<number, unknown> | undefined
    const user = (data[22] as Record<number, unknown> | undefined)?.[2] as
      | Record<number, unknown>
      | undefined
    return {
      uid: data[1], uname: data[2] || user?.[1], msg_type: data[5], timestamp: data[7],
      privilege_type: data[16], uface: user?.[2],
      fans_medal: medal && { medal_level: medal[2], medal_name: medal[3], is_lighted: medal[8] },
    }
  } catch {
    return null
  }
}
