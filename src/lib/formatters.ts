const faDateTimeFormatter = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const faDateFormatter = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'long',
});

export function formatPersianDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return faDateTimeFormatter.format(date);
}

export function formatPersianDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return faDateFormatter.format(date);
}
