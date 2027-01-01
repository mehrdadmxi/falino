import { useId, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, Loader2 } from 'lucide-react';
import { getPasswordStrength } from '../lib/passwordStrength';
import type { NoticeBanner } from '../types/auth';

interface AlertBannerProps {
  notice: NoticeBanner | null;
}

export function AlertBanner({ notice }: AlertBannerProps) {
  if (!notice) return null;

  const styles =
    notice.type === 'success'
      ? 'border-[#C9A45C]/45 bg-[#1B1912] text-[#F4E3B8]'
      : notice.type === 'error'
        ? 'border-[#B85450]/45 bg-[#1E1213] text-[#F5C6C4]'
        : 'border-white/15 bg-[#15171C] text-[#D8D2C5]';

  const Icon =
    notice.type === 'success'
      ? CheckCircle2
      : notice.type === 'error'
        ? AlertCircle
        : Info;

  return (
    <div
      role={notice.type === 'error' ? 'alert' : 'status'}
      aria-live={notice.type === 'error' ? 'assertive' : 'polite'}
      className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm leading-6 ${styles}`}
    >
      <Icon className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{notice.text}</span>
    </div>
  );
}

interface TextFieldProps {
  label: string;
  type?: 'text' | 'email';
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string;
  dir?: 'rtl' | 'ltr';
  required?: boolean;
  disabled?: boolean;
}

export function TextField({
  label,
  type = 'text',
  name,
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
  dir = 'rtl',
  required = true,
  disabled = false,
}: TextFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-[#E6E0D3]">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        dir={dir}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`w-full min-h-[46px] rounded-lg border bg-[#0E1014] px-4 py-2.5 text-base sm:text-sm text-[#F3EFE6] placeholder:text-[#6E6A61] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/55 disabled:opacity-60 ${
          dir === 'ltr' ? 'ltr-field' : 'text-right'
        } ${
          error
            ? 'border-[#B85450]/70 focus-visible:ring-[#B85450]/50'
            : 'border-white/12 hover:border-[#C9A45C]/35 focus:border-[#C9A45C]/65'
        }`}
      />
      {error ? (
        <p id={errorId} className="text-xs text-[#F0A8A5]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface PasswordFieldProps {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string;
  showStrength?: boolean;
  required?: boolean;
  disabled?: boolean;
}

export function PasswordField({
  label,
  name,
  value,
  onChange,
  placeholder = '••••••••',
  autoComplete = 'current-password',
  error,
  showStrength = false,
  required = true,
  disabled = false,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const errorId = `${id}-error`;
  const strength = showStrength ? getPasswordStrength(value) : null;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-[#E6E0D3]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          dir="ltr"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`w-full min-h-[46px] rounded-lg border bg-[#0E1014] py-2.5 pl-12 pr-4 text-base sm:text-sm text-[#F3EFE6] placeholder:text-[#6E6A61] ltr-field transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/55 disabled:opacity-60 ${
            error
              ? 'border-[#B85450]/70 focus-visible:ring-[#B85450]/50'
              : 'border-white/12 hover:border-[#C9A45C]/35 focus:border-[#C9A45C]/65'
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
          className="absolute inset-y-0 left-0 flex w-11 items-center justify-center text-[#9A9488] hover:text-[#DFC07A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A45C]/55 rounded-l-lg"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      {showStrength && value.length > 0 && strength ? (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9E988C]">استحکام رمز عبور</span>
            <span className={strength.score >= 3 ? 'text-[#DFC07A]' : 'text-[#CFC8B9]'}>
              {strength.label}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((level) => (
              <div
                key={level}
                className={`h-1 rounded-full transition-colors duration-150 ${
                  strength.score >= level
                    ? strength.score >= 3
                      ? 'bg-[#C9A45C]'
                      : strength.score === 2
                        ? 'bg-[#B99660]'
                        : 'bg-[#B85450]'
                    : 'bg-white/10'
                }`}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[#9E988C]">
            <span className={`inline-flex items-center gap-1.5 ${strength.hasMinLength ? 'text-[#DFC07A]' : ''}`}>
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${strength.hasMinLength ? 'bg-[#C9A45C]' : 'bg-white/20'}`} />
              حداقل ۸ نویسه
            </span>
            <span className={`inline-flex items-center gap-1.5 ${strength.hasLetter ? 'text-[#DFC07A]' : ''}`}>
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${strength.hasLetter ? 'bg-[#C9A45C]' : 'bg-white/20'}`} />
              حرف انگلیسی
            </span>
            <span className={`inline-flex items-center gap-1.5 ${strength.hasNumber ? 'text-[#DFC07A]' : ''}`}>
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${strength.hasNumber ? 'bg-[#C9A45C]' : 'bg-white/20'}`} />
              عدد
            </span>
          </div>
        </div>
      ) : null}

      {error ? (
        <p id={errorId} className="text-xs text-[#F0A8A5]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface SubmitButtonProps {
  children: React.ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
}

export function SubmitButton({
  children,
  loading = false,
  loadingLabel = 'در حال پردازش...',
  disabled = false,
}: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#C9A45C] px-6 py-3 text-sm font-semibold text-[#0B0C0F] hover:bg-[#DFC07A] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFC07A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#14161B]"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      <span>{loading ? loadingLabel : children}</span>
    </button>
  );
}
