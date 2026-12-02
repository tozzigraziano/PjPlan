import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './views.css';
import { applyDocumentPreferences, useUiStore } from './stores/ui';

// Tema e lingua applicati prima del primo render (niente flash del tema sbagliato)
applyDocumentPreferences(useUiStore.getState().theme, useUiStore.getState().lang);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
