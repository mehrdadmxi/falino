import type { AuthRoute, UserProfile } from '../types/auth';

interface TopBarProps {
  currentRoute: AuthRoute;
  user: UserProfile | null;
  onNavigate: (route: AuthRoute) => void;
  onLogout: () => void;
  loggingOut: boolean;
}

export function TopBar({ currentRoute, user, onNavigate, onLogout, loggingOut }: TopBarProps) {
  const navItems: Array<{ route: AuthRoute; label: string }> = [
    { route: '/login', label: 'ورود' },
    { route: '/register', label: 'ثبت‌نام' },
    { route: '/security', label: 'امنیت حساب' },
  ];

  return (
    <header className="w-full border-b border-[#C9A45C]/15 bg-[#0B0C0F]/90 backdrop-blur-md sticky top-0 z-30">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate(user ? '/security' : '/login')}
          className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#DFC07A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/60 rounded-md px-1"
        >
          فالینو
        </button>

        <nav aria-label="ناوبری اصلی" className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/60 rounded-sm ${
                  active
                    ? 'text-[#F6EAD0]'
                    : 'text-[#A8A295] hover:text-[#F3EFE6]'
                }`}
              >
                {item.label}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[21px] h-[1px] bg-[#C9A45C]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          {user ? (
            <button
              key="logout-btn"
              type="button"
              onClick={onLogout}
              disabled={loggingOut}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#C9A45C]/40 bg-transparent px-4 py-2 text-xs sm:text-sm font-medium text-[#DFC07A] hover:bg-[#C9A45C]/10 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/60"
            >
              {loggingOut ? 'در حال خروج...' : 'خروج از حساب'}
            </button>
          ) : (
            <button
              key="guest-cta-btn"
              type="button"
              onClick={() => onNavigate(currentRoute === '/register' ? '/login' : '/register')}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#C9A45C] px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B0C0F] hover:bg-[#DFC07A] cursor-pointer whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFC07A]"
            >
              {currentRoute === '/register' ? 'ورود به حساب' : 'ساخت حساب'}
            </button>
          )}
        </div>
      </div>

      {/* Compact single-row mobile nav */}
      <nav
        aria-label="ناوبری موبایل"
        className="flex md:hidden items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2 text-xs overflow-x-auto"
      >
        {navItems.map((item) => {
          const active = currentRoute === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`px-2 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active ? 'text-[#DFC07A] font-semibold' : 'text-[#A8A295]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
