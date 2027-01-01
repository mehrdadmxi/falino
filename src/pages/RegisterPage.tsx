import { useState } from 'react';
import { authApi } from '../lib/api';
import { AlertBanner, PasswordField, SubmitButton, TextField } from '../components/FormPrimitives';
import type { AuthRoute, NoticeBanner, UserProfile } from '../types/auth';

interface RegisterPageProps {
  initialEmail?: string;
  onSuccess: (user: UserProfile, notice: NoticeBanner) => void;
  onNavigate: (route: AuthRoute, options?: { email?: string }) => void;
}

export function RegisterPage({ initialEmail = '', onSuccess, onNavigate }: RegisterPageProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<NoticeBanner | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setFieldErrors({});
    setLoading(true);

    const result = await authApi.register({
      fullName,
      email,
      password,
    });
    setLoading(false);

    if (!result.ok) {
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      setNotice({
        type: 'error',
        text: result.message || 'ثبت‌نام انجام نشد. لطفاً اطلاعات را بررسی کنید.',
      });
      return;
    }

    if (result.data.user) {
      setPassword('');
      onSuccess(result.data.user, {
        type: 'success',
        text: result.message || 'حساب کاربری شما با موفقیت ایجاد شد.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#C9A45C]">ایجاد حساب جدید</p>
        <h1 className="font-display text-[26px] sm:text-4xl font-bold leading-snug text-[#F6F1E6]">
          ثبت‌نام در فالینو
        </h1>
        <p className="text-sm leading-6 text-[#A8A295]">
          حساب کاربری خود را تنها با نام، نشانی ایمیل و رمز عبور ایجاد کنید.
        </p>
      </div>

      <AlertBanner notice={notice} />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          label="نام و نام خانوادگی"
          name="fullName"
          type="text"
          autoComplete="name"
          placeholder="مثال: سارا محمدی"
          value={fullName}
          onChange={setFullName}
          error={fieldErrors.fullName}
          disabled={loading}
        />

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
          autoComplete="new-password"
          showStrength
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
          disabled={loading}
        />

        <div className="pt-2">
          <SubmitButton loading={loading} loadingLabel="در حال ایجاد حساب...">
            ایجاد حساب کاربری
          </SubmitButton>
        </div>
      </form>

      <div className="border-t border-white/[0.08] pt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-[#A8A295]">
        <span>قبلاً ثبت‌نام کرده‌اید؟</span>
        <button
          type="button"
          onClick={() => onNavigate('/login', { email })}
          className="font-medium text-[#DFC07A] hover:text-[#F4E3B8] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
        >
          ورود به حساب
        </button>
      </div>
    </div>
  );
}
