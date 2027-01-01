export interface PasswordStrengthInfo {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hasMinLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasExtraStrength: boolean;
}

export function getPasswordStrength(password: string): PasswordStrengthInfo {
  const hasMinLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasExtraStrength = password.length >= 12 || (/[A-Z]/.test(password) && /[^A-Za-z0-9]/.test(password));

  let raw = 0;
  if (hasMinLength) raw += 1;
  if (hasLetter) raw += 1;
  if (hasNumber) raw += 1;
  if (hasExtraStrength) raw += 1;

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
    hasExtraStrength,
  };
}
