import { ref, type Ref } from 'vue'
import { usePersistedStorage } from '@/shared/storage/persist'
import { useObsStoreLocalPreview } from './previewContext'

export function useLiveTracking(componentId: string, channel: Ref<string>) {
  if (useObsStoreLocalPreview().value) return ref(false)
  return usePersistedStorage(() => `Setting.ObsStore.${componentId}.${channel.value}.AutoTrack`, false)
}
