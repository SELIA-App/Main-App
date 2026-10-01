import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { initTheme } from '@/ui/hooks/useTheme'
import { initAnalytics } from '@/infrastructure/analytics/posthog'
import App from './App.tsx'

if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'

window.addEventListener('pageshow', () => {
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (navigation?.type === 'reload') window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
})

initTheme()
initAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
