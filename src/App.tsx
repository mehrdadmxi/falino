import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthShowcasePanel } from './components/AuthShowcasePanel';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { AlertBanner } from './components/FormPrimitives';
import { TopBar } from './components/TopBar';
import { authApi } from './lib/api';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import type { AuthRoute, NoticeBanner, UserProfile } from './types/auth';

const VALID_ROUTES: AuthRoute[] = ['/', '/login', '/register'];

function parseLocation(): { route: AuthRoute; email: string } {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const email = params.get('email') ?? '';

  if (VALID_ROUTES.includes(path as AuthRoute)) {
    return { route: path as AuthRoute, email };
  }
  return { route: '/', email };
}

export default function App() {
  const initial = parseLocation();
  const [route, setRoute] = useState<AuthRoute>(initial.route);
  const [sharedEmail, setSharedEmail] = useState<string>(initial.email);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [globalNotice, setGlobalNotice] = useState<NoticeBanner | null>(null);

  const navigate = useCallback(
    (
      nextRoute: AuthRoute,
      options?: {
        email?: string;
        notice?: NoticeBanner;
        replace?: boolean;
        sectionId?: string;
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
      } else if (window.location.pathname !== nextRoute) {
        window.history.pushState({}, '', url.pathname);
      }

      if (nextRoute === '/' && options?.sectionId) {
        window.setTimeout(() => {
          const el = document.getElementById(options.sectionId!);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }, 40);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      const sessionRes = await authApi.session();
      if (cancelled) return;

      const currentPath = window.location.pathname;
      if (sessionRes.ok && sessionRes.data.authenticated && sessionRes.data.user) {
        setUser(sessionRes.data.user);
        if (currentPath !== '/') {
          navigate('/', { replace: true });
        }
      } else {
        setUser(null);
        if (currentPath === '/security' || (!VALID_ROUTES.includes(currentPath as AuthRoute) && currentPath !== '/')) {
          navigate('/', { replace: true });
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
      const currentPath = window.location.pathname;
      const next = parseLocation();
      if (next.email) setSharedEmail(next.email);

      if (currentPath === '/security') {
        navigate('/', { replace: true });
        return;
      }

      if ((next.route === '/login' || next.route === '/register') && user) {
        navigate('/', { replace: true });
        return;
      }

      setRoute(next.route);
      setGlobalNotice(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [navigate, user]);

  useEffect(() => {
    if (!globalNotice || globalNotice.type !== 'success') return;
    const timer = window.setTimeout(() => setGlobalNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [globalNotice]);

  const handleSessionExpired = useCallback(
    (notice: NoticeBanner) => {
      setUser(null);
      setChangePasswordOpen(false);
      navigate('/login', { replace: true, notice });
    },
    [navigate],
  );

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    const result = await authApi.logout();
    setLoggingOut(false);
    if (!result.ok && result.status !== 401) {
      setGlobalNotice({
        type: 'error',
        text: result.message || 'خروج از حساب انجام نشد. لطفاً دوباره تلاش کنید.',
      });
      return;
    }
    setUser(null);
    setChangePasswordOpen(false);
    navigate('/', {
      replace: true,
      notice: {
        type: 'info',
        text: 'با موفقیت از حساب کاربری خود خارج شدید.',
      },
    });
  }, [loggingOut, navigate]);

  const handleAuthSuccess = useCallback(
    (authedUser: UserProfile, notice: NoticeBanner) => {
      setUser(authedUser);
      navigate('/', { replace: true, notice });
    },
    [navigate],
  );

  const isAuthPage = route === '/login' || route === '/register';

  return (
    <div className="min-h-screen min-h-dvh flex flex-col bg-[#0B0C0F] text-[#F3EFE6]">
      <TopBar
        currentRoute={route}
        user={user}
        onNavigate={navigate}
        onLogout={() => void handleLogout()}
        onOpenChangePassword={() => setChangePasswordOpen(true)}
        loggingOut={loggingOut}
      />

      <main className="flex-1 w-full mx-auto max-w-6xl px-3.5 py-5 sm:px-6 sm:py-8 lg:px-8">
        {bootstrapping ? (
          <div className="flex min-h-[360px] sm:min-h-[420px] items-center justify-center">
            <div className="flex items-center gap-3 text-sm text-[#A8A295]">
              <Loader2 className="h-5 w-5 animate-spin text-[#C9A45C]" aria-hidden="true" />
              <span>در حال بارگذاری فالینو...</span>
            </div>
          </div>
        ) : isAuthPage && !user ? (
          <div className="grid grid-cols-1 gap-6 lg:gap-8 lg:grid-cols-12 items-stretch">
            <section className="lg:col-span-6 flex flex-col justify-center rounded-2xl border border-[#C9A45C]/18 bg-[#121419]/95 p-5 sm:p-8 lg:p-9 min-w-0">
              {globalNotice ? (
                <div className="mb-5 sm:mb-6">
                  <AlertBanner notice={globalNotice} />
                </div>
              ) : null}

              {route === '/login' ? (
                <LoginPage
                  initialEmail={sharedEmail}
                  onSuccess={handleAuthSuccess}
                  onNavigate={navigate}
                />
              ) : (
                <RegisterPage
                  initialEmail={sharedEmail}
                  onSuccess={handleAuthSuccess}
                  onNavigate={navigate}
                />
              )}
            </section>

            <div className="lg:col-span-6 min-w-0">
              <AuthShowcasePanel />
            </div>
          </div>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            <AlertBanner notice={globalNotice} />
            <HomePage user={user} />
          </div>
        )}
      </main>

      <footer className="border-t border-white/[0.06] py-5 sm:py-6 mt-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-4 text-center text-xs text-[#8C877C] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:text-right lg:px-8">
          <p>فالینو · فال حافظ و تأمل روزانه</p>
          <p>تمامی حقوق برای وب‌سایت فالینو محفوظ است.</p>
        </div>
      </footer>

      <ChangePasswordModal
        open={changePasswordOpen && Boolean(user)}
        onClose={() => setChangePasswordOpen(false)}
        onSuccess={(updatedAt) => {
          if (updatedAt) {
            setUser((prev) => (prev ? { ...prev, updatedAt } : prev));
          }
        }}
        onSessionExpired={handleSessionExpired}
      />
    </div>
  );
}
