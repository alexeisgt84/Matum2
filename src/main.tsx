import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { router } from './router'
import { registerChunkPreloadErrorHandler } from './lib/lazyWithRetry'
import './index.css'

registerChunkPreloadErrorHandler()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
    <Toaster position="top-right" />
  </React.StrictMode>,
)

// Register Capacitor PWA elements only on app routes (not public storefronts)
const path = window.location.pathname
const appPrefixes = ['/login', '/register', '/forgot-password', '/catalogs', '/followed-catalogs', '/profile', '/admin']
const isAppRoute = path === '/' || appPrefixes.some((prefix) => path.startsWith(prefix))
if (isAppRoute) {
  setTimeout(() => {
    import('@ionic/pwa-elements/loader')
      .then(({ defineCustomElements }) => defineCustomElements(window))
      .catch(() => {});
  }, 1500);
}
