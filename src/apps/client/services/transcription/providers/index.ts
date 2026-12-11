import type { TranscriptionProfile } from '@/shared/models/transcription'

import type { TranscriptionProviderCallbacks, TranscriptionProviderClient } from '../types'
import {
  OpenAITranscriptionClient,
  type RealtimeConnectionResolver,
  VtsuruTranscriptionClient,
} from './openai'
import { TencentTranscriptionClient } from './tencent'

export interface CreateProviderOptions {
  resolveBuiltinConnection?: RealtimeConnectionResolver
}

export function createProvider(
  profile: TranscriptionProfile,
  callbacks: TranscriptionProviderCallbacks,
  options?: CreateProviderOptions,
): TranscriptionProviderClient {
  if (profile.provider === 'tencent') {
    return new TencentTranscriptionClient(profile, callbacks)
  }
  if (profile.provider === 'vtsuru') {
    if (!options?.resolveBuiltinConnection) {
      throw new Error('缺少本站转写服务的令牌签发回调')
    }
    return new VtsuruTranscriptionClient(options.resolveBuiltinConnection, callbacks)
  }
  return new OpenAITranscriptionClient(profile, callbacks)
}
