import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ConsoleView } from './components/ConsoleView';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/^\/console\/?$/.test(window.location.pathname) ? <ConsoleView /> : <App />}
  </React.StrictMode>
);
