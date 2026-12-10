import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppProviders } from './global/AppProviders.tsx'
import { clientEnv } from './global/env.ts'
import { initMonitoring } from './global/monitoring.ts'
import { createAppRouter } from './router.ts'
import './styles.css'

void initMonitoring(clientEnv)

const container = document.getElementById('root')
if (!container) throw new Error('The root element is missing from index.html.')

createRoot(container).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={createAppRouter()} />
    </AppProviders>
  </StrictMode>,
)
