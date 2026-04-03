import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { InterwovenProvider } from './providers/InterwovenProvider';
import './styles/globals.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <InterwovenProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </InterwovenProvider>
  </React.StrictMode>,
);
