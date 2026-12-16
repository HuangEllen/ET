import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import App from './App';
import { AppProvider, useApp } from './context/AppContext';
import { createAppTheme } from './theme';

/**
 * Theme wrapper that responds to AppContext theme state
 * Follows UI Design System principle: dynamic theme switching
 */
function ThemedApp() {
  const { theme, fontSize } = useApp();
  const currentTheme = createAppTheme(theme, fontSize);

  return (
    <ThemeProvider theme={currentTheme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <AppProvider>
      <ThemedApp />
    </AppProvider>
  </React.StrictMode>
);
