import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { HotelStoreProvider } from './context/HotelStore';
import { ToastProvider } from './components/ui';
import { ConfirmProvider } from './components/ConfirmDialog';
import './styles/global.css';
import './styles/royal-shine.css';
import './styles/polish.css';
import './styles/responsive.css';
import { watchTables } from './utils/tableLabels';
import { guardNumberInputs } from './utils/numberInputs';

watchTables(document.getElementById('root'));
guardNumberInputs();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <ConfirmProvider>
        <AuthProvider>
          <HotelStoreProvider>
            <App />
          </HotelStoreProvider>
        </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>
);
