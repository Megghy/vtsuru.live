import { computed, inject, provide, toValue } from 'vue'
import type { ComputedRef, InjectionKey, MaybeRefOrGetter } from 'vue'

const OBS_STORE_LOCAL_PREVIEW_KEY: InjectionKey<ComputedRef<boolean>> = Symbol('obs-store-local-preview')

export function provideObsStoreLocalPreview(enabled: MaybeRefOrGetter<boolean>) {
  const flag = computed(() => Boolean(toValue(enabled)))
  provide(OBS_STORE_LOCAL_PREVIEW_KEY, flag)
  return flag
}

export function useObsStoreLocalPreview(): ComputedRef<boolean> {
  return inject(
    OBS_STORE_LOCAL_PREVIEW_KEY,
    computed(() => false),
  )
}
