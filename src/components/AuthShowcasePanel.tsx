import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

const HERO_PANEL_IMAGE = '/src/assets/images/faalino_luxury_panel_1798821837130.jpg';

export function AuthShowcasePanel() {
  const [imageError, setImageError] = useState(false);

  return (
    <aside className="relative hidden lg:flex lg:flex-col lg:justify-between overflow-hidden rounded-2xl border border-[#C9A45C]/20 bg-[#101216] min-h-[520px] xl:min-h-[560px] h-full">
      {!imageError ? (
        <img
          src={HERO_PANEL_IMAGE}
          alt="سنگ مرمر تیره با نقش هندسی طلایی فالینو"
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#17191F] via-[#0F1116] to-[#1D1810]"
        >
          <ShieldCheck className="h-24 w-24 text-[#C9A45C]/25" />
        </div>
      )}

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#090A0D]/95 via-[#0B0C0F]/55 to-[#0B0C0F]/25"
      />

      <div className="relative z-10 p-7 xl:p-10">
        <p className="font-display text-3xl xl:text-4xl font-bold text-[#DFC07A]">فالینو</p>
        <p className="mt-2 text-xs text-[#C7C0B2]">
          حساب کاربری امن · احراز هویت ایمیل
        </p>
      </div>

      <div className="relative z-10 p-7 xl:p-10 space-y-5 xl:space-y-6">
        <h2 className="font-display text-2xl xl:text-3xl leading-[1.45] font-bold text-[#F6F1E6] max-w-md">
          نیتی کنید و به فضای آرام فالینو وارد شوید
        </h2>
        <p className="text-sm leading-7 text-[#CFC9BC] max-w-md">
          با ثبت‌نام یا ورود به حساب کاربری، مستقیم وارد وب‌سایت فالینو می‌شوید و به فال حافظ و فال روزانه دسترسی خواهید داشت.
        </p>

        <div className="grid grid-cols-3 gap-3 xl:gap-6 border-t border-[#C9A45C]/25 pt-5 xl:pt-6 text-right">
          <div className="min-w-0">
            <p className="text-[11px] xl:text-xs text-[#A8A295]">ذخیره‌سازی رمز</p>
            <p className="mt-1 font-mono text-sm text-[#DFC07A]">
              <span dir="ltr" className="inline-block">bcrypt</span>
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] xl:text-xs text-[#A8A295]">مدیریت نشست</p>
            <p className="mt-1 text-sm font-medium text-[#F3EFE6]">قابل ابطال</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] xl:text-xs text-[#A8A295]">نشست ماندگار</p>
            <p className="mt-1 text-sm font-medium text-[#F3EFE6] tabular-nums">۳۰ روز</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
