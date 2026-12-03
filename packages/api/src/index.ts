export {
  AuthSessionManager,
  extractBootstrapToken,
  getDefaultAuthSession,
  type StoredAuthCookie,
  useAuthCredentialRevision,
} from './auth'
export {
  getSelectedBiliCredential,
  readSelectedBiliToken,
  useSelectedBiliCredential,
  writeSelectedBiliToken,
} from './bili-credential'
export {
  ApiBusinessError,
  ApiClient,
  ApiHttpError,
  getDefaultApiClient,
  unwrapOk,
  vtsuruMutator,
  type ApiClientConfig,
  type ApiRequestOptions,
  type APIRoot,
  type PaginationResponse,
} from './client'
export {
  ApiEndpointManager,
  DEFAULT_API_ORIGINS,
  getDefaultApiEndpoints,
  type ApiEndpointConfig,
  type ApiEndpointKey,
} from './endpoints'
export { createAppQueryClient } from './query-client'
export {
  createMsgPackHubConnection,
  getDefaultRealtimeBus,
  RealtimeBus,
  useRealtimeTopic,
  type RealtimeBusOptions,
  type RealtimeEventHandler,
} from './realtime'
export {
  rebaseDraftWithIncoming,
  useSettingDraft,
  type UseSettingDraftOptions,
  type UseSettingDraftResult,
} from './use-setting-draft'

export { fetchObsSongList } from './obs-song-list'
export {
  fetchMimoCustomVoices,
  previewMimoCustomVoice,
  removeMimoCustomVoice,
  saveMimoCustomVoice,
  synthesizeMimoTts,
} from './mimo-tts'
export { listCosyVoiceCustomVoices, synthesizeCosyVoiceTts } from './cosyvoice-tts'
export { synthesizeOpenAiTts } from './openai-tts'
export {
  fetchTtsVoiceCatalog,
  HOSTED_SPEECH_DEFAULTS,
  isHostedSpeechProvider,
  synthesizeHostedSpeech,
  type HostedSpeechAudio,
  type HostedSpeechProvider,
} from './tts-audio'
