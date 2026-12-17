import React from 'react';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import { ToastProvider } from './ui.jsx';
import { InfoProvider } from './info.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <InfoProvider><AuthProvider><ToastProvider><App /></ToastProvider></AuthProvider></InfoProvider>
    </BrowserRouter>
  </React.StrictMode>
);
