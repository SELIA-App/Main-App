import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { initTheme } from '@/ui/hooks/useTheme'
import { initAnalytics } from '@/infrastructure/analytics/posthog'
import App from './App.tsx'

initTheme()
initAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
