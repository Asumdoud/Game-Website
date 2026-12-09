import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './club/motion.css'
import App from './App.jsx'
import './club/refresh.css'
import './club/unslop.css'
import { ClubProvider } from './club/ClubContext'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ClubProvider>
      <App />
    </ClubProvider>
  </StrictMode>,
)
