import { useEffect, useRef, useState } from 'react';
import { ChevronDown, KeyRound, LogOut } from 'lucide-react';
import type { AuthRoute, UserProfile } from '../types/auth';

interface TopBarProps {
  currentRoute: AuthRoute;
  user: UserProfile | null;
  onNavigate: (route: AuthRoute, options?: { sectionId?: string }) => void;
  onLogout: () => void;
  onOpenChangePassword: () => void;
  loggingOut: boolean;
}

export function TopBar({
  currentRoute,
  user,
  onNavigate,
  onLogout,
  onOpenChangePassword,
  loggingOut,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    setMenuOpen(false);
  }, [currentRoute, user?.id]);

  const firstName = user?.fullName.trim().split(/\s+/)[0] || 'حساب کاربری';

  const navItems: Array<{ label: string; route: AuthRoute; sectionId?: string }> = [
    { label: 'خانه', route: '/', sectionId: 'home' },
    { label: 'فال حافظ', route: '/', sectionId: 'hafez' },
    { label: 'فال روزانه', route: '/', sectionId: 'daily' },
  ];

  return (
    <header className="w-full border-b border-[#C9A45C]/15 bg-[#0B0C0F]/92 backdrop-blur-md sticky top-0 z-30">
      <div className="mx-auto flex h-14 md:h-16 max-w-6xl items-center justify-between gap-3 sm:gap-6 lg:gap-8 px-3.5 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('/', { sectionId: 'home' })}
          className="font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-[#DFC07A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/60 rounded-md px-1"
        >
          فالینو
        </button>

        <nav aria-label="ناوبری اصلی" className="hidden md:flex h-full items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = currentRoute === '/' && item.sectionId === 'home';
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.route, { sectionId: item.sectionId })}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full items-center px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/60 rounded-sm ${
                  active
                    ? 'text-[#F6EAD0]'
                    : 'text-[#A8A295] hover:text-[#F3EFE6]'
                }`}
              >
                {item.label}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#C9A45C]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          {user ? (
            <div ref={menuRef} className="relative">
              <button
                key="account-menu-btn"
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex min-h-[38px] sm:min-h-[40px] max-w-[160px] sm:max-w-[200px] items-center justify-center gap-1.5 rounded-lg border border-[#C9A45C]/40 bg-transparent px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm font-medium text-[#DFC07A] hover:bg-[#C9A45C]/10 cursor-pointer whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/60"
              >
                <span className="truncate">{firstName}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  aria-label="منوی حساب کاربری"
                  className="absolute left-0 mt-2 w-60 rounded-xl border border-[#C9A45C]/25 bg-[#121419] p-1.5 shadow-2xl z-40"
                >
                  <div className="px-3 py-2.5 border-b border-white/[0.08] mb-1">
                    <p className="text-sm font-medium text-[#F6F1E6] truncate">{user.fullName}</p>
                    <p
                      dir="ltr"
                      className="ltr-field mt-0.5 font-mono text-[11px] text-[#9E988C] truncate"
                    >
                      {user.email}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenChangePassword();
                    }}
                    className="flex w-full min-h-[40px] items-center gap-2.5 rounded-lg px-3 py-2 text-xs sm:text-sm text-[#E6E0D3] hover:bg-white/[0.06] hover:text-[#DFC07A] cursor-pointer transition-colors"
                  >
                    <KeyRound className="h-4 w-4 shrink-0 text-[#C9A45C]" aria-hidden="true" />
                    <span>تغییر رمز عبور</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={loggingOut}
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="flex w-full min-h-[40px] items-center gap-2.5 rounded-lg px-3 py-2 text-xs sm:text-sm text-[#F0A8A5] hover:bg-[#B85450]/12 disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{loggingOut ? 'در حال خروج...' : 'خروج از حساب'}</span>
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <button
              key="guest-cta-btn"
              type="button"
              onClick={() => onNavigate(currentRoute === '/login' ? '/register' : '/login')}
              className="inline-flex min-h-[38px] sm:min-h-[40px] items-center justify-center rounded-lg bg-[#C9A45C] px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[#0B0C0F] hover:bg-[#DFC07A] cursor-pointer whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFC07A]"
            >
              {currentRoute === '/login' ? 'ثبت‌نام' : 'ورود به حساب'}
            </button>
          )}
        </div>
      </div>

      {/* Compact single-row mobile nav */}
      <nav
        aria-label="ناوبری موبایل"
        className="flex md:hidden items-center justify-around gap-2 border-t border-white/[0.06] px-3 text-xs overflow-x-auto"
      >
        {navItems.map((item) => {
          const active = currentRoute === '/' && item.sectionId === 'home';
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.route, { sectionId: item.sectionId })}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[38px] px-3 py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active ? 'text-[#DFC07A] font-semibold' : 'text-[#A8A295] hover:text-[#F3EFE6]'
              }`}
            >
              {item.label}
              {active ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-1 bottom-0 h-[1.5px] bg-[#C9A45C]"
                />
              ) : null}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
