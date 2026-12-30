import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { ENVIRONMENT } from './core/environment'

const root = document.getElementById('root')!
if (ENVIRONMENT.kind === 'invalid') {
  // Stop before any storage is opened; never fall back to production.
  root.textContent = `Preview stopped: ${ENVIRONMENT.reason}. Forhåndsvisningen er stoppet.`
} else {
  void import('./App').then(({ default: App }) =>
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
}
