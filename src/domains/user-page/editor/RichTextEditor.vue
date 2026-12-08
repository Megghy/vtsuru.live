<script setup lang="ts">
import { watch } from 'vue'

import type { APIFileModel } from '@/api/generated/model'
import { filterUsedRichTextImages, resolveRichTextImageUrls } from '@/domains/user-page/block/richTextImages'
import RichTextEditor from '@/shared/components/RichTextEditor.vue'
import { FileStore, uploadFiles } from '@/shared/services/fileUpload'
import { toast } from '@/shared/utils'

const html = defineModel<string>('html', { required: true })
const imagesFile = defineModel<APIFileModel[]>('imagesFile', { default: () => [] })

async function uploadConfigImage(file: File) {
  const [result] = await uploadFiles(file, FileStore.Configs)
  if (!result?.path) throw new Error('图片上传结果缺少地址')
  if (!imagesFile.value.some((x) => x.id === result.id)) {
    imagesFile.value = [...imagesFile.value, result]
  }
  toast.success('图片上传成功')
  return {
    src: result.path,
    alt: result.name || file.name,
  }
}

watch(
  [() => html.value, () => imagesFile.value],
  ([currentHtml, currentFiles]) => {
    const resolved = resolveRichTextImageUrls(currentHtml, currentFiles)
    if (resolved !== currentHtml) {
      html.value = resolved
      return
    }
    const next = filterUsedRichTextImages(currentHtml, currentFiles)
    if (next.length !== currentFiles.length) imagesFile.value = next
  },
  { immediate: true, flush: 'post' },
)
</script>

<template>
  <RichTextEditor
    v-model="html"
    profile="page-block"
    placeholder="请输入富文本内容..."
    :max-length="10000"
    min-height="220px"
    max-height="380px"
    aria-label="页面富文本内容"
    :upload-image="uploadConfigImage"
  />
</template>
