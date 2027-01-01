import { z } from 'zod';

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export const emailSchema = z
  .string({ error: 'وارد کردن نشانی ایمیل الزامی است.' })
  .trim()
  .min(1, 'وارد کردن نشانی ایمیل الزامی است.')
  .max(254, 'نشانی ایمیل بیش از حد طولانی است.')
  .email('نشانی ایمیل معتبر نیست.')
  .transform(normalizeEmail);

export const fullNameSchema = z
  .string({ error: 'وارد کردن نام و نام خانوادگی الزامی است.' })
  .trim()
  .min(2, 'نام و نام خانوادگی باید حداقل ۲ نویسه باشد.')
  .max(100, 'نام و نام خانوادگی نباید بیشتر از ۱۰۰ نویسه باشد.');

export const passwordPolicySchema = z
  .string({ error: 'وارد کردن رمز عبور الزامی است.' })
  .min(8, 'رمز عبور باید حداقل ۸ نویسه باشد.')
  .max(128, 'رمز عبور نباید بیشتر از ۱۲۸ نویسه باشد.')
  .refine((value) => /[A-Za-z]/.test(value), {
    message: 'رمز عبور باید شامل حداقل یک حرف انگلیسی باشد.',
  })
  .refine((value) => /\d/.test(value), {
    message: 'رمز عبور باید شامل حداقل یک عدد باشد.',
  });

export const registerSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  password: passwordPolicySchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: 'وارد کردن رمز عبور الزامی است.' })
    .min(1, 'وارد کردن رمز عبور الزامی است.')
    .max(128, 'رمز عبور نامعتبر است.'),
  rememberMe: z.boolean().optional().default(false),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: 'وارد کردن رمز عبور فعلی الزامی است.' })
      .min(1, 'وارد کردن رمز عبور فعلی الزامی است.')
      .max(128),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string({ error: 'تکرار رمز عبور جدید الزامی است.' }),
    revokeOtherSessions: z.boolean().optional().default(true),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'رمز عبور جدید و تکرار آن یکسان نیستند.',
    path: ['confirmPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'رمز عبور جدید نباید با رمز عبور فعلی یکسان باشد.',
    path: ['newPassword'],
  });

export function extractFirstZodMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'اطلاعات واردشده معتبر نیست.';
}

export function extractFieldErrors(error: z.ZodError): Record<string, string> {
  const map: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !map[key]) {
      map[key] = issue.message;
    }
  }
  return map;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hasMinLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasSpecialOrUpper: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const hasMinLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecialOrUpper = /[A-Z]/.test(password) && /[^A-Za-z0-9]/.test(password);

  let raw = 0;
  if (hasMinLength) raw += 1;
  if (hasLetter) raw += 1;
  if (hasNumber) raw += 1;
  if (password.length >= 12 || hasSpecialOrUpper) raw += 1;

  const score = Math.min(4, raw) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: 'بسیار ضعیف',
    1: 'ضعیف',
    2: 'متوسط',
    3: 'خوب',
    4: 'بسیار قوی',
  };

  return {
    score,
    label: labels[score],
    hasMinLength,
    hasLetter,
    hasNumber,
    hasSpecialOrUpper,
  };
}

export function parseUserAgentLabel(userAgent: string | null | undefined): string {
  if (!userAgent) return 'دستگاه ناشناس';

  let browser = 'مرورگر وب';
  if (/Edg\//i.test(userAgent)) browser = 'Microsoft Edge';
  else if (/Firefox\//i.test(userAgent)) browser = 'Firefox';
  else if (/Chrome\//i.test(userAgent) && !/Chromium\//i.test(userAgent)) browser = 'Chrome';
  else if (/Safari\//i.test(userAgent) && !/Chrome\//i.test(userAgent)) browser = 'Safari';
  else if (/curl\//i.test(userAgent)) browser = 'کلاینت API';

  let os = 'سیستم ناشناس';
  if (/Windows/i.test(userAgent)) os = 'Windows';
  else if (/iPhone|iPad/i.test(userAgent)) os = 'iOS';
  else if (/Android/i.test(userAgent)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(userAgent)) os = 'macOS';
  else if (/Linux/i.test(userAgent)) os = 'Linux';

  return `${browser} · ${os}`;
}

export function maskIpAddress(ip: string | null | undefined): string {
  if (!ip) return 'نامشخص';
  const cleaned = ip.replace(/^::ffff:/, '');
  if (cleaned === '127.0.0.1' || cleaned === '::1') return 'اتصال محلی';
  if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.*.*`;
    }
  }
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').filter(Boolean);
    return `${parts.slice(0, 2).join(':')}:*`;
  }
  return 'ثبت‌شده';
}
