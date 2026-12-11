export class AudioFrameBuffer {
  private pending = new Uint8Array(0)

  constructor(
    private readonly frameSize: number,
    private readonly emit: (frame: Uint8Array) => void,
  ) {}

  append(chunk: Uint8Array) {
    const joined = new Uint8Array(this.pending.length + chunk.length)
    joined.set(this.pending)
    joined.set(chunk, this.pending.length)
    let offset = 0
    while (joined.length - offset >= this.frameSize) {
      this.emit(joined.slice(offset, offset + this.frameSize))
      offset += this.frameSize
    }
    this.pending = joined.slice(offset)
  }

  clear() {
    this.pending = new Uint8Array(0)
  }
}

export function pcmFrameSize(sampleRate: number) {
  return (sampleRate * 2) / 5
}

export function toBase64(bytes: Uint8Array) {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return btoa(binary)
}

/** 从 16-bit little-endian PCM 字节计算感知音量电平（0–100）。 */
export function calcPcm16Level(bytes: Uint8Array): number {
  const sampleCount = Math.floor(bytes.byteLength / 2)
  if (sampleCount === 0) return 0
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2)
  let sumSquares = 0
  for (let i = 0; i < sampleCount; i++) {
    const normalized = view.getInt16(i * 2, true) / 32768
    sumSquares += normalized * normalized
  }
  const rms = Math.sqrt(sumSquares / sampleCount)
  if (rms <= 1e-5) return 0
  const db = 20 * Math.log10(rms)
  // 将 -54 dB ~ -6 dB 映射到 0 ~ 100
  const ratio = (db + 54) / 48
  return Math.max(0, Math.min(100, Math.round(ratio * 100)))
}
