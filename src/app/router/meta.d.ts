import 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    layout?: 'user' | 'manage' | 'open-live' | 'obs' | 'client' | 'none'
    workspace?: 'streamer' | 'user'
    transparent?: boolean
  }
}
