import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { StorefrontPage } from './components/StorefrontPage';
import './index.css';

function StorefrontApp() {
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    try {
      if (localStorage.getItem('botanica_theme') === 'dark') {
        document.documentElement.classList.add('dark');
        setIsDark(true);
      }
    } catch {
      // Respect browser storage restrictions.
    }
  }, []);

  const toggleTheme = () => {
    setIsDark((previous) => {
      const next = !previous;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('botanica_theme', next ? 'dark' : 'light');
      } catch {
        // Respect browser storage restrictions.
      }
      return next;
    });
  };

  return <StorefrontPage isDark={isDark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StorefrontApp />
  </StrictMode>
);
