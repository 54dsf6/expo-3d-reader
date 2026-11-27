/// <reference types="vite/client" />
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { isCapacitorNative } from './utils/platform';
import './index.css';

// Register lightweight offline Service Worker in production web builds (skip in Vite dev & native APK)
if (
  import.meta.env.PROD &&
  !isCapacitorNative() &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore SW registration errors on restricted origins
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
