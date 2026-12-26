import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { PortalShimmer } from './components/Shimmer'
import { loadSavedLanguages } from './savedLanguage'

const root = createRoot(document.getElementById('root')!)
if (location.pathname.startsWith('/portal')) root.render(<PortalShimmer />)
await loadSavedLanguages()

root.render(
  <StrictMode>
    <App />
  </StrictMode>,
)
