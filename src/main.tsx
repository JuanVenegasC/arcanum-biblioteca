import '@fontsource-variable/inter';
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import './styles.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { queryClient } from './data/store';
import { router } from './router';

// Al publicar una versión nueva, una pestaña abierta busca archivos que ya no existen: se recarga una vez.
window.addEventListener('vite:preloadError', event => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('arcanum-recarga')) < 10_000) return;
    sessionStorage.setItem('arcanum-recarga', String(Date.now()));
  } catch { return; }
  event.preventDefault();
  location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user"><RouterProvider router={router} /></MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
