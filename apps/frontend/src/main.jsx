import React from 'react';
import ReactDOM from 'react-dom/client';
import { GoogleOAuthProvider } from '@react-oauth/google';
import App from './App.jsx';
import { MotionConfig } from 'motion/react';
import './index.css';

// Evitar que el navegador restaure la posición de scroll al recargar.
if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <MotionConfig reducedMotion="user"><App /></MotionConfig>
    </GoogleOAuthProvider>
  </React.StrictMode>
);
