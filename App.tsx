import React, { useState, useEffect } from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { ConfigProvider, useConfig } from './context/ConfigContext';
import { RadioAudioProvider } from './context/RadioAudioContext';
import PublicView from './components/PublicView';
import { RadioAppShell } from './components/RadioAppShell';
import { BackgroundEffects } from './components/BackgroundEffects';
import { LivePushManager } from './components/LivePushManager';
import { AdminPanel } from './admin/AdminPanel';
import { Login } from './admin/Login';
import { SmartDisplayView } from './components/SmartDisplayView';
import { SeoHelmet } from './components/SeoHelmet';

const VIEW_MODE_STORAGE_KEY = 'buenisima_view_mode';

// Component to handle global style injection based on config
const ThemeApplicator: React.FC = () => {
    const { config } = useConfig();

    useEffect(() => {
        const root = document.documentElement;
        const { appearance } = config;

        // Apply Colors
        root.style.setProperty('--color-primary', appearance.primaryColor);
        root.style.setProperty('--color-secondary', appearance.secondaryColor);
        root.style.setProperty('--color-heading', appearance.headingColor || appearance.primaryColor);
        
        const hasCustomBg = !!(appearance.seasonal?.enabled && appearance.seasonal.backgroundType !== 'theme');

        // Theme Mode Colors (Dark/Light)
        if (appearance.themeMode === 'light') {
            root.style.setProperty('--color-surface', hasCustomBg ? 'rgba(255, 255, 255, 0.72)' : (appearance.backgroundColor || '#ffffff'));
            root.style.setProperty('--color-surface-alt', hasCustomBg ? 'rgba(243, 244, 246, 0.76)' : '#f3f4f6'); // gray-100
            root.style.setProperty('--color-text', appearance.textColor || '#1f2937'); // gray-800
            root.style.setProperty('--color-text-muted', '#4b5563'); // gray-600
        } else {
            root.style.setProperty('--color-surface', hasCustomBg ? 'rgba(3, 7, 18, 0.55)' : '#030712'); // gray-950
            root.style.setProperty('--color-surface-alt', hasCustomBg ? 'rgba(17, 24, 39, 0.62)' : '#111827'); // gray-900
            root.style.setProperty('--color-text', '#f9fafb'); // gray-50
            root.style.setProperty('--color-text-muted', '#9ca3af'); // gray-400
        }

        // Apply Fonts
        // Fallback for Helvetica to system font
        const bodyFontStack = appearance.bodyFont === 'Helvetica' ? 'Helvetica, Arial, sans-serif' : `"${appearance.bodyFont}", sans-serif`;
        const headingFontStack = appearance.headingFont === 'Helvetica' ? 'Helvetica, Arial, sans-serif' : `"${appearance.headingFont}", serif`;

        root.style.setProperty('--font-body', bodyFontStack);
        root.style.setProperty('--font-heading', headingFontStack);

    }, [config]);

    return null;
};

const AppLoader = () => {
    return (
        <div className="fixed inset-0 min-h-screen bg-[#030712] flex flex-col items-center justify-center z-50">
            <div className="w-16 h-16 border-4 border-white/20 border-t-white/80 rounded-full animate-spin"></div>
            <p className="mt-4 text-white/50 text-sm animate-pulse tracking-widest uppercase">Cargando...</p>
        </div>
    );
};

const PublicExperience: React.FC = () => {
    const { config } = useConfig();
    const configuredDefault = config.appearance.defaultViewMode === 'app' ? 'app' : 'web';

    const [viewMode, setViewMode] = useState<'web' | 'app'>(() => {
        try {
            const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
            if (saved === 'app' || saved === 'web') return saved;
        } catch (_) {}
        return configuredDefault;
    });

    const [navigationSignal, setNavigationSignal] = useState<{ sectionId: string; nonce: number } | null>(null);

    // Sync with admin default if visitor hasn't explicitly toggled a preference yet
    useEffect(() => {
        try {
            const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
            if (saved !== 'app' && saved !== 'web') {
                setViewMode(configuredDefault);
            }
        } catch (_) {
            setViewMode(configuredDefault);
        }
    }, [configuredDefault]);

    const handleSetViewMode = (mode: 'web' | 'app') => {
        setViewMode(mode);
        try {
            localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
        } catch (_) {}
        if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const showToggle = config.appearance.showViewModeToggle !== false;

    return (
        <RadioAudioProvider>
            <BackgroundEffects config={config.appearance.seasonal} />
            {viewMode === 'app' ? (
                <RadioAppShell
                    onDisableAppMode={() => handleSetViewMode('web')}
                    navigationSignal={navigationSignal}
                />
            ) : (
                <PublicView
                    onEnableAppMode={() => handleSetViewMode('app')}
                    showAppModeToggle={showToggle}
                    navigationSignal={navigationSignal}
                />
            )}
            <LivePushManager
                onNavigateSection={(sectionId) =>
                    setNavigationSignal({ sectionId, nonce: Date.now() })
                }
            />
        </RadioAudioProvider>
    );
};

const AppContent: React.FC = () => {
  const { isConfigLoaded } = useConfig();
  const [route, setRoute] = useState(window.location.hash || '#/');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(window.location.hash || '#/');
    };
    const handleQuotaExceeded = () => {
      setMapsQuotaExceeded(true);
    };

    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  if (!isConfigLoaded) {
      return <AppLoader />;
  }

  return (
    <>
        <SeoHelmet route={route} />
        <ThemeApplicator />
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        {route.startsWith('#/admin') ? (
            <AdminPanel />
        ) : route.startsWith('#/login') ? (
            <Login />
        ) : route.startsWith('#/pantalla') || route.startsWith('#/display') || route.startsWith('#/tv') || route.startsWith('#/player') || route.startsWith('#/google') ? (
            <SmartDisplayView />
        ) : (
            <PublicExperience />
        )}
    </>
  );
};

const App: React.FC = () => {
  return (
    <HelmetProvider>
      <ConfigProvider>
        <AppContent />
      </ConfigProvider>
    </HelmetProvider>
  );
};

export default App;