// Application entry point: mounts <App /> into #root inside React StrictMode
// (dev-only double-render checks). Providers (React Query, helmet, toasts)
// and the router live inside App.jsx.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
