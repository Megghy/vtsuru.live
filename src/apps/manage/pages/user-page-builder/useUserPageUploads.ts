import type { Ref } from 'vue'
import { ref } from 'vue'

import type { BlockNode, BlockPageProject } from '@/domains/user-page/block/schema'
import { countImagesInBlocks, MAX_PAGE_IMAGES } from '@/domains/user-page/block/schema'
import { reportUserPageError } from '@/domains/user-page/runtime/observability'
import type { UserPageConfig, UserPagesSettings } from '@/domains/user-page/types'
import { useFilePicker } from '@/shared/composables/useFilePicker'
import { FileStore, UploadStage, uploadFiles } from '@/shared/services/fileUpload'

import { USER_PAGE_IMAGE_EXTENSIONS, USER_PAGE_IMAGE_MAX_BYTES, validateUserPageImageFiles } from './userPageImageUpload'

type UploadKey = 'imageFile' | 'avatarFile'

type PendingUploadContext =
  | { kind: 'block'; blockId: string; key: UploadKey }
  | { kind: 'itemImage'; blockId: string; item: Record<string, any>; itemIndex: number }
  | { kind: 'galleryBulk'; blockId: string }
  | { kind: 'pageBackground' }
  | { kind: 'globalBackground' }
  | { kind: 'pageBackgroundOverride' }

export interface UseUserPageUploadsOptions {
  currentProject: Ref<BlockPageProject | null>
  settings: Ref<UserPagesSettings>
  currentPage: Ref<UserPageConfig>
  ensurePropsObject: (block: BlockNode) => Record<string, any>
  notify: {
    success: (content: string) => void
    error: (content: string) => void
  }
}

export function useUserPageUploads(opts: UseUserPageUploadsOptions) {
  const isUploading = ref(false)
  const uploadQueue = ref<Array<{ name: string; stage: UploadStage }>>([])
  const { open: openImagePicker } = useFilePicker({
    accept: USER_PAGE_IMAGE_EXTENSIONS,
    maxSize: USER_PAGE_IMAGE_MAX_BYTES,
    onError: opts.notify.error,
  })
  const { open: openAudioPicker } = useFilePicker({
    accept: '.mp3,.wav,.ogg,.m4a,.webm,audio/*',
    maxSize: 10 * 1024 * 1024,
    onError: opts.notify.error,
  })

  function asObject(v: unknown): Record<string, any> | null {
    if (!v || typeof v !== 'object') return null
    if (Array.isArray(v)) return null
    return v as Record<string, any>
  }

  function findBlockById(blocks: BlockNode[], id: string): BlockNode | null {
    for (const b of blocks) {
      if (b.id === id) return b
      if (b.type !== 'layout') continue
      const propsObj = asObject(b.props)
      const children = Array.isArray(propsObj?.children) ? (propsObj.children as BlockNode[]) : null
      if (!children?.length) continue
      const found = findBlockById(children, id)
      if (found) return found
    }
    return null
  }

  function openForContext(ctx: PendingUploadContext) {
    openImagePicker({
      multiple: ctx.kind === 'galleryBulk',
      onSelect: (files) => handleUploadFiles(ctx, files),
    })
  }

  function triggerUpload(block: BlockNode, key: UploadKey) {
    if (!opts.currentProject.value) {
      opts.notify.error('当前页不是区块模式，无法上传')
      return
    }
    openForContext({ kind: 'block', blockId: block.id, key })
  }

  function triggerUploadItemImage(block: BlockNode, itemIndex: number) {
    if (!opts.currentProject.value) {
      opts.notify.error('当前页不是区块模式，无法上传')
      return
    }
    if (!Number.isInteger(itemIndex) || itemIndex < 0) {
      opts.notify.error('无效的图片索引')
      return
    }
    const items = opts.ensurePropsObject(block).items
    const item = Array.isArray(items) ? asObject(items[itemIndex]) : null
    if (!item) {
      opts.notify.error('找不到要上传到的图片项')
      return
    }
    openForContext({ kind: 'itemImage', blockId: block.id, item, itemIndex })
  }

  function triggerUploadGalleryBulk(block: BlockNode) {
    if (!opts.currentProject.value) {
      opts.notify.error('当前页不是区块模式，无法上传')
      return
    }
    openForContext({ kind: 'galleryBulk', blockId: block.id })
  }

  function triggerUploadPageBackground() {
    if (!opts.currentProject.value) {
      opts.notify.error('当前页不是区块模式，无法上传')
      return
    }
    openForContext({ kind: 'pageBackground' })
  }

  function triggerUploadGlobalBackground() {
    openForContext({ kind: 'globalBackground' })
  }

  function triggerUploadPageBackgroundOverride() {
    openForContext({ kind: 'pageBackgroundOverride' })
  }

  async function handleUploadFiles(ctx: PendingUploadContext, files: File[]) {
    if (!files.length) return
    const isBulk = ctx.kind === 'galleryBulk'
    const requiresProject =
      ctx.kind === 'pageBackground' || ctx.kind === 'block' || ctx.kind === 'itemImage' || ctx.kind === 'galleryBulk'
    const project = requiresProject ? opts.currentProject.value : null
    if (requiresProject && !project) {
      opts.notify.error('当前页不是区块模式，无法上传')
      return
    }
    const fileError = validateUserPageImageFiles(files, isBulk)
    if (fileError) {
      opts.notify.error(fileError)
      return
    }

    if (ctx.kind !== 'pageBackground' && ctx.kind !== 'globalBackground' && ctx.kind !== 'pageBackgroundOverride') {
      const block = findBlockById(project.blocks, ctx.blockId)
      if (!block) {
        opts.notify.error('找不到要上传到的区块，可能已被删除')
        return
      }

      const currentImages = countImagesInBlocks(project.blocks, false)
      const willAddNewImage = (() => {
        const propsObj = opts.ensurePropsObject(block)
        if (ctx.kind === 'block') {
          const hasFile = !!propsObj[ctx.key]
          const hasUrl = typeof propsObj.url === 'string' && propsObj.url.trim().length > 0
          return !hasFile && !hasUrl
        }
        if (ctx.kind === 'itemImage') {
          if (!Array.isArray(propsObj.items)) return true
          const it = ctx.item
          if (!it || typeof it !== 'object' || Array.isArray(it)) return true
          const hasFile = !!it.imageFile
          const hasUrl = typeof it.url === 'string' && it.url.trim().length > 0
          return !hasFile && !hasUrl
        }
        if (ctx.kind === 'galleryBulk') {
          if (block.type !== 'imageGallery') return false
          return true
        }
        return false
      })()
      if (ctx.kind === 'galleryBulk') {
        if (currentImages + files.length > MAX_PAGE_IMAGES) {
          opts.notify.error(
            `图片数量将超出上限 ${currentImages + files.length}/${MAX_PAGE_IMAGES}，请减少选择数量或先删除一些图片`,
          )
          return
        }
      } else if (willAddNewImage && currentImages >= MAX_PAGE_IMAGES) {
        opts.notify.error(`图片数量已达上限 ${currentImages}/${MAX_PAGE_IMAGES}，请先删除一些图片`)
        return
      }
    }

    isUploading.value = true
    uploadQueue.value = files.map((file) => ({ name: file.name, stage: UploadStage.Preparing }))
    try {
      const uploadedList = await uploadFiles(isBulk ? files : files[0], FileStore.Configs, (stage) => {
        uploadQueue.value = uploadQueue.value.map((item) => ({ ...item, stage: stage as UploadStage }))
      })
      if (!uploadedList?.length) throw new Error('上传失败：无返回结果')
      if (ctx.kind === 'pageBackground') {
        project.theme ??= {}
        ;(project.theme as any).pageBackgroundImageFile = uploadedList[0]
        if ((project.theme as any).pageBackgroundType !== 'image') (project.theme as any).pageBackgroundType = 'image'
      } else if (ctx.kind === 'globalBackground') {
        opts.settings.value.background ??= {}
        ;(opts.settings.value.background as any).pageBackgroundImageFile = uploadedList[0]
        if ((opts.settings.value.background as any).pageBackgroundType !== 'image')
          (opts.settings.value.background as any).pageBackgroundType = 'image'
      } else if (ctx.kind === 'pageBackgroundOverride') {
        opts.currentPage.value.background ??= {}
        ;(opts.currentPage.value.background as any).pageBackgroundImageFile = uploadedList[0]
        if ((opts.currentPage.value.background as any).pageBackgroundType !== 'image')
          (opts.currentPage.value.background as any).pageBackgroundType = 'image'
      } else {
        const block = findBlockById(project.blocks, ctx.blockId)
        if (!block) throw new Error('找不到要上传到的区块，可能已被删除')

        if (ctx.kind === 'block') {
          const propsObj = opts.ensurePropsObject(block)
          propsObj[ctx.key] = uploadedList[0]
        } else if (ctx.kind === 'itemImage') {
          const propsObj = opts.ensurePropsObject(block)
          if (!Array.isArray(propsObj.items)) propsObj.items = []
          const it =
            propsObj.items.find((item: unknown) => item === ctx.item) ??
            (typeof ctx.itemIndex === 'number' ? asObject(propsObj.items[ctx.itemIndex]) : null)
          if (!it) throw new Error('找不到要上传到的图片项，可能已被删除或撤销')
          it.imageFile = uploadedList[0]
        } else if (ctx.kind === 'galleryBulk') {
          const propsObj = opts.ensurePropsObject(block)
          if (block.type !== 'imageGallery') throw new Error('当前区块不是图片组，无法写入上传结果')
          if (!Array.isArray(propsObj.items)) propsObj.items = []
          uploadedList.forEach((f) => {
            propsObj.items.push({ imageFile: f, desc: '' })
          })
        } else {
          throw new Error('未知的上传上下文')
        }
      }
      opts.notify.success('已上传')
    } catch (e) {
      reportUserPageError(e, 'upload')
      opts.notify.error((e as Error).message || String(e))
    } finally {
      isUploading.value = false
    }
  }

  function clearUploadedFile(block: BlockNode, key: UploadKey) {
    const propsObj = opts.ensurePropsObject(block)
    delete propsObj[key]
  }

  function clearUploadedItemImage(block: BlockNode, itemIndex: number) {
    const propsObj = opts.ensurePropsObject(block)
    if (!Array.isArray(propsObj.items)) return
    const it = propsObj.items[itemIndex]
    if (!it || typeof it !== 'object' || Array.isArray(it)) return
    delete it.imageFile
  }

  function clearPageBackgroundImageFile() {
    const project = opts.currentProject.value
    if (!project) throw new Error('当前页不是区块模式，无法清除')
    if (!project.theme) return
    delete (project.theme as any).pageBackgroundImageFile
  }

  function clearGlobalBackgroundImageFile() {
    const bg = opts.settings.value.background as any
    if (!bg) return
    delete bg.pageBackgroundImageFile
  }

  function clearPageBackgroundOverrideImageFile() {
    const bg = opts.currentPage.value.background as any
    if (!bg) return
    delete bg.pageBackgroundImageFile
  }

  function resolveUploadTarget(target: Record<string, any> | (() => Record<string, any> | null | undefined)) {
    return typeof target === 'function' ? target() : target
  }

  function triggerUploadTargetImage(
    target: Record<string, any> | (() => Record<string, any> | null | undefined),
    key = 'imageFile',
  ) {
    openImagePicker({
      multiple: false,
      onSelect: async (files) => {
        if (!files.length) return
        const fileError = validateUserPageImageFiles(files, false)
        if (fileError) {
          opts.notify.error(fileError)
          return
        }
        isUploading.value = true
        uploadQueue.value = [{ name: files[0].name, stage: UploadStage.Preparing }]
        try {
          const uploadedList = await uploadFiles(files[0], FileStore.Configs, (stage) => {
            uploadQueue.value = uploadQueue.value.map((item) => ({ ...item, stage: stage as UploadStage }))
          })
          if (!uploadedList?.length) throw new Error('上传失败：无返回结果')
          const liveTarget = resolveUploadTarget(target)
          if (!liveTarget) throw new Error('找不到上传目标，可能已被删除或撤销')
          liveTarget[key] = uploadedList[0]
          opts.notify.success('已上传图片')
        } catch (e) {
          reportUserPageError(e, 'upload')
          opts.notify.error((e as Error).message || String(e))
        } finally {
          isUploading.value = false
        }
      },
    })
  }

  function triggerUploadTargetAudio(
    target: Record<string, any> | (() => Record<string, any> | null | undefined),
    key = 'audioFile',
  ) {
    openAudioPicker({
      multiple: false,
      onSelect: async (files) => {
        if (!files.length) return
        isUploading.value = true
        uploadQueue.value = [{ name: files[0].name, stage: UploadStage.Preparing }]
        try {
          const uploadedList = await uploadFiles(files[0], FileStore.Configs, (stage) => {
            uploadQueue.value = uploadQueue.value.map((item) => ({ ...item, stage: stage as UploadStage }))
          })
          if (!uploadedList?.length) throw new Error('上传失败：无返回结果')
          const liveTarget = resolveUploadTarget(target)
          if (!liveTarget) throw new Error('找不到上传目标，可能已被删除或撤销')
          liveTarget[key] = uploadedList[0]
          opts.notify.success('已上传音频')
        } catch (e) {
          reportUserPageError(e, 'upload')
          opts.notify.error((e as Error).message || String(e))
        } finally {
          isUploading.value = false
        }
      },
    })
  }

  return {
    isUploading,
    uploadQueue,
    triggerUpload,
    triggerUploadItemImage,
    triggerUploadGalleryBulk,
    triggerUploadPageBackground,
    triggerUploadGlobalBackground,
    triggerUploadPageBackgroundOverride,
    triggerUploadTargetImage,
    triggerUploadTargetAudio,
    clearUploadedFile,
    clearUploadedItemImage,
    clearPageBackgroundImageFile,
    clearGlobalBackgroundImageFile,
    clearPageBackgroundOverrideImageFile,
  }
}
