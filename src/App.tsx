import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthShowcasePanel } from './components/AuthShowcasePanel';
import { AlertBanner } from './components/FormPrimitives';
import { TopBar } from './components/TopBar';
import { authApi } from './lib/api';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { SecuritySettingsPage } from './pages/SecuritySettingsPage';
import type { AuthRoute, NoticeBanner, UserProfile } from './types/auth';

const VALID_ROUTES: AuthRoute[] = ['/login', '/register', '/security'];

function parseLocation(): { route: AuthRoute; email: string } {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const email = params.get('email') ?? '';

  if (VALID_ROUTES.includes(path as AuthRoute)) {
    return { route: path as AuthRoute, email };
  }
  return { route: '/login', email };
}

export default function App() {
  const initial = parseLocation();
  const [route, setRoute] = useState<AuthRoute>(initial.route);
  const [sharedEmail, setSharedEmail] = useState<string>(initial.email);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [globalNotice, setGlobalNotice] = useState<NoticeBanner | null>(null);

  const navigate = useCallback(
    (
      nextRoute: AuthRoute,
      options?: {
        email?: string;
        notice?: NoticeBanner;
        replace?: boolean;
      },
    ) => {
      if (options?.email !== undefined) setSharedEmail(options.email);
      setGlobalNotice(options?.notice ?? null);
      setRoute(nextRoute);

      const url = new URL(window.location.href);
      url.pathname = nextRoute;
      url.search = '';
      if (options?.replace) {
        window.history.replaceState({}, '', url.pathname);
      } else {
        window.history.pushState({}, '', url.pathname);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      const sessionRes = await authApi.session();
      if (cancelled) return;

      if (sessionRes.ok && sessionRes.data.authenticated && sessionRes.data.user) {
        setUser(sessionRes.data.user);
        const current = parseLocation();
        if (current.route === '/login' || current.route === '/register' || window.location.pathname === '/') {
          navigate('/security', { replace: true });
        }
      } else {
        setUser(null);
        const current = parseLocation();
        if (current.route === '/security') {
          navigate('/login', {
            replace: true,
            notice: {
              type: 'info',
              text: 'برای مشاهده تنظیمات امنیت حساب، لطفاً وارد شوید.',
            },
          });
        } else if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
          window.history.replaceState({}, '', '/login');
        }
      }
      setBootstrapping(false);
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocation();
      setRoute(next.route);
      if (next.email) setSharedEmail(next.email);
      setGlobalNotice(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    await authApi.logout();
    setLoggingOut(false);
    setUser(null);
    navigate('/login', {
      replace: true,
      notice: {
        type: 'info',
        text: 'با موفقیت از حساب کاربری خود خارج شدید.',
      },
    });
  };

  const handleRouteClick = (nextRoute: AuthRoute) => {
    if (nextRoute === '/security' && !user) {
      navigate('/login', {
        notice: {
          type: 'info',
          text: 'برای دسترسی به تنظیمات امنیت حساب ابتدا وارد شوید.',
        },
      });
      return;
    }
    navigate(nextRoute);
  };

  const isWideSecurityView = route === '/security' && user !== null;

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0C0F] text-[#F3EFE6]">
      <TopBar
        currentRoute={route}
        user={user}
        onNavigate={handleRouteClick}
        onLogout={() => void handleLogout()}
        loggingOut={loggingOut}
      />

      <main className="flex-1 w-full mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {bootstrapping ? (
          <div className="flex min-h-[420px] items-center justify-center">
            <div className="flex items-center gap-3 text-sm text-[#A8A295]">
              <Loader2 className="h-5 w-5 animate-spin text-[#C9A45C]" aria-hidden="true" />
              <span>در حال بررسی وضعیت نشست کاربری...</span>
            </div>
          </div>
        ) : isWideSecurityView ? (
          <div className="space-y-6">
            <AlertBanner notice={globalNotice} />
            <SecuritySettingsPage
              user={user}
              onUserUpdated={setUser}
              onSignedOut={(notice) => {
                setUser(null);
                navigate('/login', { replace: true, notice });
              }}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
            <section className="lg:col-span-6 flex flex-col justify-center rounded-2xl border border-[#C9A45C]/18 bg-[#121419]/95 p-6 sm:p-9">
              {globalNotice ? (
                <div className="mb-6">
                  <AlertBanner notice={globalNotice} />
                </div>
              ) : null}

              {route === '/login' ? (
                <LoginPage
                  initialEmail={sharedEmail}
                  onSuccess={(loggedUser, notice) => {
                    setUser(loggedUser);
                    navigate('/security', { replace: true, notice });
                  }}
                  onNavigate={handleRouteClick}
                />
              ) : null}

              {route === '/register' ? (
                <RegisterPage
                  initialEmail={sharedEmail}
                  onSuccess={(createdUser, notice) => {
                    setUser(createdUser);
                    navigate('/security', { replace: true, notice });
                  }}
                  onNavigate={handleRouteClick}
                />
              ) : null}

              {route === '/security' && !user ? (
                <LoginPage
                  initialEmail={sharedEmail}
                  onSuccess={(loggedUser, notice) => {
                    setUser(loggedUser);
                    navigate('/security', { replace: true, notice });
                  }}
                  onNavigate={handleRouteClick}
                />
              ) : null}
            </section>

            <div className="lg:col-span-6">
              <AuthShowcasePanel />
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-white/[0.06] py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs text-[#8C877C] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>فالینو · سامانه احراز هویت و امنیت حساب</p>
          <p>ذخیره‌سازی رمز با bcrypt · پایگاه داده سازگار با Cloudflare D1</p>
        </div>
      </footer>
    </div>
  );
}
