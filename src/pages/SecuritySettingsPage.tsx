import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Laptop, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { authApi } from '../lib/api';
import { formatPersianDate, formatPersianDateTime } from '../lib/formatters';
import { AlertBanner, PasswordField, SubmitButton } from '../components/FormPrimitives';
import type { NoticeBanner, SessionRecord, UserProfile } from '../types/auth';

const SECURITY_EMBLEM_IMAGE = '/src/assets/images/faalino_security_emblem_1798821826036.jpg';

interface SecuritySettingsPageProps {
  user: UserProfile;
  onUserUpdated: (updater: (prev: UserProfile | null) => UserProfile | null) => void;
  onSignedOut: (notice: NoticeBanner) => void;
}

export function SecuritySettingsPage({
  user,
  onUserUpdated,
  onSignedOut,
}: SecuritySettingsPageProps) {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<NoticeBanner | null>(null);
  const [emblemError, setEmblemError] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<NoticeBanner | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fetchSessions = useCallback(async () => {
    setLoadingSessions(true);
    const result = await authApi.listSessions();
    setLoadingSessions(false);
    if (result.ok && Array.isArray(result.data.sessions)) {
      setSessions(result.data.sessions);
    } else if (result.status === 401) {
      onSignedOut({
        type: 'info',
        text: 'نشست شما منقضی شده است. لطفاً دوباره وارد شوید.',
      });
    } else {
      setSessionNotice({
        type: 'error',
        text: result.message || 'دریافت فهرست نشست‌های فعال با خطا مواجه شد.',
      });
    }
  }, [onSignedOut]);

  useEffect(() => {
    void fetchSessions();
  }, [fetchSessions]);

  const handleRevokeSession = async (session: SessionRecord) => {
    setSessionNotice(null);
    setRevokingId(session.id);
    const result = await authApi.revokeSession(session.id);
    setRevokingId(null);

    if (!result.ok) {
      setSessionNotice({
        type: 'error',
        text: result.message || 'لغو نشست انجام نشد.',
      });
      return;
    }

    if (result.data.revokedCurrent) {
      onSignedOut({
        type: 'info',
        text: 'نشست فعلی شما خاتمه یافت.',
      });
      return;
    }

    setSessions((prev) => prev.filter((item) => item.id !== session.id));
    setSessionNotice({
      type: 'success',
      text: result.message || 'نشست انتخاب‌شده لغو شد.',
    });
  };

  const handleRevokeOthers = async () => {
    setSessionNotice(null);
    setRevokingOthers(true);
    const result = await authApi.revokeOtherSessions();
    setRevokingOthers(false);

    if (!result.ok) {
      setSessionNotice({
        type: 'error',
        text: result.message || 'لغو سایر نشست‌ها انجام نشد.',
      });
      return;
    }

    setSessionNotice({
      type: 'success',
      text: result.message || 'سایر نشست‌ها لغو شدند.',
    });
    await fetchSessions();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice(null);
    setFieldErrors({});
    setChangingPassword(true);

    const result = await authApi.changePassword({
      currentPassword,
      newPassword,
      confirmPassword,
      revokeOtherSessions,
    });
    setChangingPassword(false);

    if (!result.ok) {
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      setPasswordNotice({
        type: 'error',
        text: result.message || 'تغییر رمز عبور انجام نشد.',
      });
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    if (result.data.updatedAt) {
      onUserUpdated((prev) => (prev ? { ...prev, updatedAt: result.data.updatedAt! } : prev));
    }
    setPasswordNotice({
      type: 'success',
      text: result.message || 'رمز عبور حساب شما با موفقیت تغییر یافت.',
    });
    if (revokeOtherSessions) {
      await fetchSessions();
    }
  };

  const otherSessionCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="space-y-8">
      {/* Profile & Verification Summary */}
      <section className="rounded-2xl border border-[#C9A45C]/22 bg-[#121419] p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5">
            <div className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-xl border border-[#C9A45C]/30 bg-[#0E1014]">
              {!emblemError ? (
                <img
                  src={SECURITY_EMBLEM_IMAGE}
                  alt="نشان امنیتی فالینو"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <ShieldCheck className="h-8 w-8 text-[#C9A45C]" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-medium text-[#C9A45C]">تنظیمات امنیت حساب</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F6F1E6] truncate">
                {user.fullName}
              </h1>
              <p className="text-xs sm:text-sm text-[#A8A295]">
                <span className="ltr-field inline-block font-mono text-[#CFC9BC] break-all">{user.email}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await authApi.logout();
              onSignedOut({
                type: 'info',
                text: 'با موفقیت از حساب کاربری خارج شدید.',
              });
            }}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-[#E6E0D3] hover:border-[#C9A45C]/45 hover:text-[#DFC07A] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>خروج از این دستگاه</span>
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-6 sm:grid-cols-3 text-sm">
          <div>
            <p className="text-xs text-[#9E988C]">تاریخ عضویت</p>
            <p className="mt-1 text-[#F3EFE6] tabular-nums">{formatPersianDate(user.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs text-[#9E988C]">آخرین به‌روزرسانی امنیتی</p>
            <p className="mt-1 text-[#F3EFE6] tabular-nums">{formatPersianDateTime(user.updatedAt)}</p>
          </div>
          <div>
            <p className="text-xs text-[#9E988C]">نشست‌های فعال</p>
            <p className="mt-1 text-[#F3EFE6] tabular-nums">{sessions.length} دستگاه متصل</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Active Sessions */}
        <section className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#121419] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-[#F6F1E6]">
                <Laptop className="h-4 w-4 text-[#C9A45C]" aria-hidden="true" />
                <span>نشست‌های فعال</span>
              </h2>
              <p className="text-xs text-[#9E988C]">
                دستگاه‌هایی که در حال حاضر به حساب شما دسترسی دارند.
              </p>
            </div>

            {otherSessionCount > 0 ? (
              <button
                type="button"
                onClick={() => void handleRevokeOthers()}
                disabled={revokingOthers}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#B85450]/40 px-3.5 py-1.5 text-xs font-medium text-[#F0A8A5] hover:bg-[#B85450]/10 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{revokingOthers ? 'در حال لغو...' : 'خروج از سایر دستگاه‌ها'}</span>
              </button>
            ) : null}
          </div>

          <AlertBanner notice={sessionNotice} />

          {loadingSessions ? (
            <div className="space-y-3" aria-busy="true" aria-label="در حال بارگذاری نشست‌ها">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-20 rounded-xl border border-white/[0.06] bg-[#0E1014] animate-pulse"
                />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#9E988C]">
              هیچ نشست فعالی ثبت نشده است.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-[#F3EFE6]">
                      <span>{session.deviceLabel}</span>
                      {session.isCurrent ? (
                        <>
                          <span aria-hidden="true" className="text-[#6E6A61]">·</span>
                          <span className="text-xs font-medium text-[#DFC07A]">نشست فعلی</span>
                        </>
                      ) : null}
                      {session.rememberMe ? (
                        <>
                          <span aria-hidden="true" className="text-[#6E6A61]">·</span>
                          <span className="text-xs text-[#9E988C]">ورود ماندگار</span>
                        </>
                      ) : null}
                    </div>
                    <p className="text-xs text-[#9E988C] tabular-nums leading-6">
                      <span>نشانی شبکه: {session.ipLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>ورود: {formatPersianDateTime(session.createdAt)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>انقضا: {formatPersianDateTime(session.expiresAt)}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRevokeSession(session)}
                    disabled={revokingId === session.id}
                    aria-label={
                      session.isCurrent
                        ? 'خروج از نشست فعلی'
                        : `لغو نشست ${session.deviceLabel}`
                    }
                    className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-white/12 px-3.5 py-1.5 text-xs font-medium text-[#CFC9BC] hover:border-[#B85450]/50 hover:text-[#F0A8A5] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    {revokingId === session.id
                      ? 'در حال لغو...'
                      : session.isCurrent
                        ? 'خروج'
                        : 'لغو نشست'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Change Password */}
        <section className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#121419] p-6 sm:p-7 space-y-5">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[#F6F1E6]">
              <KeyRound className="h-4 w-4 text-[#C9A45C]" aria-hidden="true" />
              <span>تغییر رمز عبور</span>
            </h2>
            <p className="text-xs text-[#9E988C]">
              رمز عبور جدید با الگوریتم bcrypt در پایگاه داده ذخیره می‌شود.
            </p>
          </div>

          <AlertBanner notice={passwordNotice} />

          <form onSubmit={handleChangePassword} noValidate className="space-y-4">
            <PasswordField
              label="رمز عبور فعلی"
              name="currentPassword"
              autoComplete="current-password"
              value={currentPassword}
              onChange={setCurrentPassword}
              error={fieldErrors.currentPassword}
              disabled={changingPassword}
            />

            <PasswordField
              label="رمز عبور جدید"
              name="newPassword"
              autoComplete="new-password"
              showStrength
              value={newPassword}
              onChange={setNewPassword}
              error={fieldErrors.newPassword}
              disabled={changingPassword}
            />

            <PasswordField
              label="تکرار رمز عبور جدید"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              error={fieldErrors.confirmPassword}
              disabled={changingPassword}
            />

            <label className="flex items-center gap-2.5 pt-1 text-xs text-[#CFC9BC] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={revokeOtherSessions}
                onChange={(e) => setRevokeOtherSessions(e.target.checked)}
                disabled={changingPassword}
                className="h-4 w-4 rounded border-white/25 bg-[#0E1014] accent-[#C9A45C]"
              />
              <span>خاتمه دادن به سایر نشست‌های فعال پس از تغییر رمز</span>
            </label>

            <SubmitButton loading={changingPassword} loadingLabel="در حال به‌روزرسانی...">
              به‌روزرسانی رمز عبور
            </SubmitButton>
          </form>
        </section>
      </div>
    </div>
  );
}
