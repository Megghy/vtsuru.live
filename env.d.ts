/// <reference types="vite/client" />
/// <reference types="vite-svg-loader" />
/// <reference types="vue/macros-global" />
declare module 'lucide-vue-next/dist/esm/icons/*.js?nav-icon' {
  import type { LucideIcon } from 'lucide-vue-next'
  const icon: LucideIcon
  export default icon
}

interface ImportMeta {
  env: {
    VITE_DEBUG_DEV_API?: string
    VITE_DEBUG_RELEASE_API?: string
    VITE_API?: string
  }
}
