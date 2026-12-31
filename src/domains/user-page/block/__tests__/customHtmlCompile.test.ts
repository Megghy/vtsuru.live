import { describe, expect, it } from 'vitest'

import { compileCustomVueSfc } from '../customHtmlCompile'
import { DEFAULT_CUSTOM_VUE_SOURCE } from '../customHtmlContract'
import { CUSTOM_CODE_TEMPLATES } from '../customHtmlTemplates'

describe('compileCustomVueSfc', () => {
  it('compiles script setup and template into a Vue.createApp runner', () => {
    const result = compileCustomVueSfc(`<script setup>
import { ref } from 'vue'
const count = ref(0)
</script>
<template>
  <button @click="count++">{{ count }}</button>
</template>
<style>
button { color: var(--foreground); }
</style>`)

    expect(result.issues).toEqual([])
    expect(result.js).toContain('Vue.createApp')
    expect(result.js).toMatch(/\bref\b/)
    expect(result.js).not.toContain("from 'vue'")
    expect(result.css).toContain('button')
  })

  it('rewrites bound assets in the template', () => {
    const result = compileCustomVueSfc(
      `<template><img data-vtsuru-asset="cover" alt=""></template>`,
    )
    expect(result.issues).toEqual([])
    expect(result.js).toContain("vtsuru.getAssetUrl('cover')")
  })

  it('rejects imports outside the allowlist', () => {
    const result = compileCustomVueSfc(`<script setup>
import axios from 'axios'
</script>
<template><div /></template>`)
    expect(result.issues.map((item) => item.message).join('\n')).toContain("不支持导入 'axios'")
    expect(result.js).toBe('')
  })

  it('rewrites dayjs and vueuse imports onto sandbox globals', () => {
    const result = compileCustomVueSfc(`<script setup>
import { ref } from 'vue'
import dayjs from 'dayjs'
import { useMouse } from '@vueuse/core'
const now = dayjs()
const { x } = useMouse()
const n = ref(0)
</script>
<template><p>{{ now }}{{ x }}{{ n }}</p></template>`)
    expect(result.issues).toEqual([])
    expect(result.js).toContain('globalThis.dayjs')
    expect(result.js).toContain('globalThis.VueUse')
    expect(result.js).toContain('useMouse')
    expect(result.js).not.toContain("from 'dayjs'")
    expect(result.js).not.toContain("from '@vueuse/core'")
  })

  it('compiles the default source and templates', () => {
    expect(compileCustomVueSfc(DEFAULT_CUSTOM_VUE_SOURCE).issues).toEqual([])
    for (const template of CUSTOM_CODE_TEMPLATES) {
      expect(compileCustomVueSfc(template.source).issues, template.key).toEqual([])
    }
  })

  it('strips TypeScript in script setup', () => {
    const result = compileCustomVueSfc(`<script setup lang="ts">
const name: string = 'ok'
</script>
<template><p>{{ name }}</p></template>`)
    expect(result.issues).toEqual([])
    expect(result.js).toContain("'ok'")
    expect(result.js).not.toContain(': string')
  })

  it('rewrites data-vtsuru-asset after nested template tags', () => {
    const result = compileCustomVueSfc(`<script setup lang="ts">
const ready = true
</script>
<template>
  <template v-if="ready"><span>ok</span></template>
  <img data-vtsuru-asset="after-nested" alt="nested">
</template>`)
    expect(result.issues).toEqual([])
    expect(result.js).toContain("vtsuru.getAssetUrl('after-nested')")
  })

  it('does not falsely reject string literals containing from clauses or import() and supports compact imports', () => {
    const result = compileCustomVueSfc(`<script setup lang="ts">
import{ref}from'vue';import { Sparkles } from 'lucide-vue-next'
const quote = ref("hello from 'somewhere' and import('literal')")
</script>
<template><Sparkles /><span>{{ quote }}</span></template>`)
    expect(result.issues).toEqual([])
    expect(result.js).toContain('globalThis.LucideVue')
    expect(result.js).toContain('globalThis.Vue')
    expect(result.js).toContain("hello from 'somewhere'")
  })

  it('rejects real dynamic import expressions and prototype property specifiers', () => {
    const result = compileCustomVueSfc(`<script setup lang="ts">
const load = () => import('axios')
</script>
<template><button @click="load">load</button></template>`)
    expect(result.issues.map((item) => item.message).join('\n')).toContain('动态 import()')

    const protoResult = compileCustomVueSfc(`<script setup lang="ts">
import x from 'toString'
</script>
<template>{{ x }}</template>`)
    expect(protoResult.issues.map((item) => item.message).join('\n')).toContain("不支持导入 'toString'")
  })
})
