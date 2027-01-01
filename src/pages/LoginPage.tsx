import { useState } from 'react';
import { authApi } from '../lib/api';
import { AlertBanner, PasswordField, SubmitButton, TextField } from '../components/FormPrimitives';
import type { AuthRoute, NoticeBanner, UserProfile } from '../types/auth';

interface LoginPageProps {
  onSuccess: (user: UserProfile, notice: NoticeBanner) => void;
  onNavigate: (route: AuthRoute, options?: { email?: string; notice?: NoticeBanner }) => void;
  initialEmail?: string;
}

export function LoginPage({ onSuccess, onNavigate, initialEmail = '' }: LoginPageProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<NoticeBanner | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setFieldErrors({});
    setLoading(true);

    const result = await authApi.login({ email, password, rememberMe });
    setLoading(false);

    if (!result.ok) {
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      setNotice({
        type: 'error',
        text: result.message || 'ورود به حساب انجام نشد. لطفاً اطلاعات را بررسی کنید.',
      });
      return;
    }

    if (result.data.user) {
      setPassword('');
      onSuccess(result.data.user, {
        type: 'success',
        text: result.message || 'با موفقیت وارد حساب کاربری خود شدید.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#C9A45C]">حساب کاربری فالینو</p>
        <h1 className="font-display text-[26px] sm:text-4xl font-bold leading-snug text-[#F6F1E6]">
          ورود با ایمیل
        </h1>
        <p className="text-sm leading-6 text-[#A8A295]">
          برای ورود به وب‌سایت فالینو، نشانی ایمیل و رمز عبور خود را وارد کنید.
        </p>
      </div>

      <AlertBanner notice={notice} />

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <TextField
          label="نشانی ایمیل"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={setEmail}
          error={fieldErrors.email}
          disabled={loading}
        />

        <PasswordField
          label="رمز عبور"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
          disabled={loading}
        />

        <div className="flex items-center pt-1">
          <label className="inline-flex min-h-[40px] items-center gap-2.5 text-sm text-[#CFC9BC] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={loading}
              className="h-4 w-4 shrink-0 rounded border-white/25 bg-[#0E1014] accent-[#C9A45C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/60"
            />
            <span>مرا به خاطر بسپار (۳۰ روز)</span>
          </label>
        </div>

        <SubmitButton loading={loading} loadingLabel="در حال بررسی اطلاعات...">
          ورود به حساب
        </SubmitButton>
      </form>

      <div className="border-t border-white/[0.08] pt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-[#A8A295]">
        <span>هنوز حساب کاربری ندارید؟</span>
        <button
          type="button"
          onClick={() => onNavigate('/register', { email })}
          className="font-medium text-[#DFC07A] hover:text-[#F4E3B8] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
        >
          ثبت‌نام در فالینو
        </button>
      </div>
    </div>
  );
}
