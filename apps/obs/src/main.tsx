import '@vtsuru/ui/styles.css'
import 'virtual:uno.css'
import './styles/obs.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root mount element #root not found')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
