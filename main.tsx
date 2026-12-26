import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary';
import App from './App.tsx';
import './index.css';

// Prevent uncaught promise rejections from causing blank screens or noisy crashes
window.addEventListener('unhandledrejection', (event) => {
  try {
    console.warn('Handled unhandledrejection safely:', event.reason);
  } catch {
    // Ignore console errors
  }
});

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
