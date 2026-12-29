import { onBeforeUnmount, ref } from 'vue'

import { uploadCover, updateCover } from '@/apps/client/api/live-manage'
import { formatClientError } from '@/apps/client/utils/clientError'
import { toast } from '@/shared/utils'

// 封面上传校验配置
const COVER_MAX_SIZE = 5 * 1024 * 1024 // 5MB
const COVER_ACCEPT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/**
 * 直播封面上传 composable: 管理封面文件选择、格式/大小校验、预览与上传应用。
 */
export function useLiveCover() {
  const coverFile = ref<File | null>(null)
  const coverPreviewUrl = ref('')
  const uploadedCoverUrl = ref('')
  const isUploadingCover = ref(false)

  const handleCoverRemove = () => {
    if (coverPreviewUrl.value) {
      URL.revokeObjectURL(coverPreviewUrl.value)
    }
    coverFile.value = null
    coverPreviewUrl.value = ''
  }

  const handleCoverFileChange = (file: File | null | undefined) => {
    if (!file) {
      handleCoverRemove()
      return
    }

    if (!COVER_ACCEPT_TYPES.has(file.type)) {
      toast.error('封面格式不支持，仅支持 JPG / PNG / WEBP')
      handleCoverRemove()
      return
    }

    if (file.size > COVER_MAX_SIZE) {
      toast.error('封面文件过大，请上传不超过 5MB 的图片')
      handleCoverRemove()
      return
    }

    coverFile.value = file
    if (coverPreviewUrl.value) {
      URL.revokeObjectURL(coverPreviewUrl.value)
    }
    coverPreviewUrl.value = URL.createObjectURL(file)
  }

  onBeforeUnmount(handleCoverRemove)

  const handleUploadCover = async () => {
    if (!coverFile.value) {
      toast.error('请先选择要上传的封面图片')
      return
    }

    try {
      isUploadingCover.value = true
      toast.info('正在上传并应用封面...')
      const uploadResponse = await uploadCover(coverFile.value)
      if (uploadResponse.code === 0 && uploadResponse.data?.location) {
        uploadedCoverUrl.value = uploadResponse.data.location

        const updateResponse = await updateCover(uploadResponse.data.location)
        if (updateResponse.code === 0) {
          toast.success('封面已上传并应用')
        } else {
          toast.error(formatClientError('封面已上传但应用失败', updateResponse.message, 'bili'))
        }
      } else {
        toast.error(formatClientError('封面上传失败', uploadResponse.message, 'bili'))
      }
    } catch (err: any) {
      console.error('封面上传或应用失败:', err)
      toast.error(formatClientError('封面上传或应用失败', err, 'bili'))
    } finally {
      isUploadingCover.value = false
    }
  }

  return {
    coverFile,
    coverPreviewUrl,
    isUploadingCover,
    handleCoverFileChange,
    handleCoverRemove,
    handleUploadCover,
  }
}
