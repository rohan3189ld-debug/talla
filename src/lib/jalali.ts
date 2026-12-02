const TZ = 'Asia/Tehran';

export function formatJalaliDate(d: Date): string {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ,
  }).format(d);
}

export function formatTime(d: Date): string {
  return new Intl.DateTimeFormat('fa-IR', {
    hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ,
  }).format(d);
}

export function formatDateTime(d: Date): string {
  return `${formatJalaliDate(d)} – ${formatTime(d)}`;
}

/** "۳ دقیقه پیش" style age, in Persian. */
export function formatAge(from: Date, now: Date): string {
  const mins = Math.max(0, Math.floor((now.getTime() - from.getTime()) / 60000));
  const nf = new Intl.NumberFormat('fa-IR');
  if (mins < 1) return 'همین الان';
  if (mins < 60) return `${nf.format(mins)} دقیقه پیش`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${nf.format(hours)} ساعت پیش`;
  return `${nf.format(Math.floor(hours / 24))} روز پیش`;
}
