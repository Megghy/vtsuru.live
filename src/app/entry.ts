import { isTauri } from '@/shared/platform'

// 仅在 Tauri 桌面环境中按需加载本地保活，避免将 @tauri-apps/api 打入 Web 首屏入口。
if (isTauri()) {
  void import('@/apps/client/services/heartbeat').then((m) => m.startHeartbeat())
}

void import('./main')
