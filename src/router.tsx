import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/Layout';
import { ErrorPage, NotFound } from './pages/Errors';
import Login from './pages/Login';
import Reset from './pages/Reset';

const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default });

export const router = createBrowserRouter([
  { path: '/login', Component: Login, ErrorBoundary: ErrorPage },
  { path: '/reset', Component: Reset, ErrorBoundary: ErrorPage },
  {
    path: '/', Component: Layout, ErrorBoundary: ErrorPage, HydrateFallback: () => null,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', lazy: page(() => import('./pages/Dashboard')) },
      { path: 'wishlist', lazy: page(() => import('./pages/Wishlist')) },
      { path: 'library', lazy: page(() => import('./pages/Library')) },
      { path: 'series', lazy: page(() => import('./pages/Series')) },
      { path: 'series/:id', lazy: async () => ({ Component: (await import('./pages/Series')).SeriesDetail }) },
      { path: 'reading', lazy: page(() => import('./pages/Reading')) },
      { path: 'books/:id', lazy: page(() => import('./pages/Book')) },
      { path: 'prices', lazy: page(() => import('./pages/Prices')) },
      { path: 'notifications', lazy: page(() => import('./pages/Notifications')) },
      { path: 'finances', lazy: page(() => import('./pages/Finances')) },
      { path: 'statistics', lazy: page(() => import('./pages/Statistics')) },
      { path: 'settings', lazy: page(() => import('./pages/Settings')) },
      { path: '*', Component: NotFound },
    ],
  },
]);
