import { createAppViteConfig } from '../../tooling/vite.shared.ts'

export default createAppViteConfig({
  host: 'obs',
  base: '/obs/',
  outDir: 'dist/obs',
  port: 5201,
  enableUno: false,
})
