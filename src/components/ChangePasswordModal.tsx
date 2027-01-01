import { useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { authApi } from '../lib/api';
import { AlertBanner, PasswordField, SubmitButton } from './FormPrimitives';
import type { NoticeBanner } from '../types/auth';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (updatedAt?: string) => void;
  onSessionExpired: (notice: NoticeBanner) => void;
}

export function ChangePasswordModal({
  open,
  onClose,
  onSuccess,
  onSessionExpired,
}: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<NoticeBanner | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    setFieldErrors({});
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setRevokeOtherSessions(true);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setFieldErrors({});
    setSubmitting(true);

    const result = await authApi.changePassword({
      currentPassword,
      newPassword,
      confirmPassword,
      revokeOtherSessions,
    });
    setSubmitting(false);

    if (!result.ok) {
      if (result.status === 401) {
        onClose();
        onSessionExpired({
          type: 'info',
          text: 'نشست شما منقضی شده است. لطفاً دوباره وارد شوید.',
        });
        return;
      }
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      setNotice({
        type: 'error',
        text: result.message || 'تغییر رمز عبور انجام نشد.',
      });
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    onSuccess(result.data.updatedAt);
    setNotice({
      type: 'success',
      text: result.message || 'رمز عبور حساب شما با موفقیت تغییر یافت.',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#C9A45C]/25 bg-[#121419] p-5 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="change-password-title"
              className="flex items-center gap-2 text-lg font-semibold text-[#F6F1E6]"
            >
              <KeyRound className="h-4 w-4 shrink-0 text-[#C9A45C]" aria-hidden="true" />
              <span>تغییر رمز عبور</span>
            </h2>
            <p className="text-xs leading-5 text-[#9E988C]">
              رمز عبور جدید با الگوریتم <span dir="ltr" className="inline-block">bcrypt</span> ذخیره می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="بستن پنجره تغییر رمز عبور"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-[#A8A295] hover:border-[#C9A45C]/40 hover:text-[#F6F1E6] cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <AlertBanner notice={notice} />

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <PasswordField
            label="رمز عبور فعلی"
            name="currentPassword"
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
            error={fieldErrors.currentPassword}
            disabled={submitting}
          />

          <PasswordField
            label="رمز عبور جدید"
            name="newPassword"
            autoComplete="new-password"
            showStrength
            value={newPassword}
            onChange={setNewPassword}
            error={fieldErrors.newPassword}
            disabled={submitting}
          />

          <PasswordField
            label="تکرار رمز عبور جدید"
            name="confirmPassword"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            error={fieldErrors.confirmPassword}
            disabled={submitting}
          />

          <label className="flex items-start gap-2.5 pt-1 text-xs leading-5 text-[#CFC9BC] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={revokeOtherSessions}
              onChange={(e) => setRevokeOtherSessions(e.target.checked)}
              disabled={submitting}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/25 bg-[#0E1014] accent-[#C9A45C]"
            />
            <span>خاتمه دادن به سایر نشست‌های فعال پس از تغییر رمز</span>
          </label>

          <div className="pt-1">
            <SubmitButton loading={submitting} loadingLabel="در حال به‌روزرسانی...">
              به‌روزرسانی رمز عبور
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}
