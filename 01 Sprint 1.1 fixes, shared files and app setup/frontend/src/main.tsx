// SHARED: the website starts here.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// UI type (HireLens Sans) is bundled in styles/main-design.css; mono is for codes and IDs.
import '@fontsource/jetbrains-mono/400.css'
import './styles/main-design.css'
import './styles/colour-theme.css'
import App from './App'
import { AuthProvider } from './helpers/signed-in-user'
import { ToastProvider } from './shared-components/loading-and-popup-messages'

// Cards and buttons: a pool of light follows the mouse (design system, page 3).
addEventListener(
  'pointermove',
  e => {
    const t = (e.target as Element | null)?.closest?.('.btn,.in.c,.dash.c') as HTMLElement | null
    if (!t) return
    const r = t.getBoundingClientRect()
    t.style.setProperty('--x', `${e.clientX - r.left}px`)
    t.style.setProperty('--y', `${e.clientY - r.top}px`)
  },
  { passive: true },
)

// Start the website
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
