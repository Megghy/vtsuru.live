import { SoundTouchNode } from '@soundtouchjs/audio-worklet'
import processorUrl from '@soundtouchjs/audio-worklet/processor?url'

export const supportsAudioOutput =
  typeof HTMLMediaElement.prototype.setSinkId === 'function' &&
  'setSinkId' in AudioContext.prototype

type RoutedContext = AudioContext & { setSinkId: (id: string) => Promise<void> }

export class KaraokeAudioGraph {
  private readonly context = new AudioContext()
  private readonly source: MediaElementAudioSourceNode
  private readonly ready: Promise<SoundTouchNode>

  constructor(element: HTMLAudioElement) {
    const context = this.context
    this.source = context.createMediaElementSource(element)
    this.ready = SoundTouchNode.register(context, processorUrl).then(() => {
      const node = new SoundTouchNode({ context })
      this.source.connect(node)
      node.connect(context.destination)
      return node
    })
  }

  async resume() {
    await Promise.all([this.ready, this.context.resume()])
  }

  async setPitch(semitones: number) {
    const node = await this.ready
    node.pitchSemitones.value = semitones
  }

  async setOutput(id: string) {
    if (supportsAudioOutput) await (this.context as RoutedContext).setSinkId(id)
  }

  dispose() {
    this.source.disconnect()
    void this.context.close()
  }
}

export function getSavedPitch(raw?: string | null, semitones?: number | null): number {
  const parsed = Number(raw?.match(/[+-]?\d+/)?.[0] ?? 0)
  const pitch = semitones ?? (raw?.includes('降') ? -Math.abs(parsed) : parsed)
  return Math.max(-6, Math.min(6, Math.round(pitch)))
}
