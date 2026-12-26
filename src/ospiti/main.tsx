import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/vt323/400.css'
import '../comune/tema.css'
import './ospiti.css'
import { ProviderSessione } from '../comune/sessione'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProviderSessione>
      <App />
    </ProviderSessione>
  </StrictMode>,
)
