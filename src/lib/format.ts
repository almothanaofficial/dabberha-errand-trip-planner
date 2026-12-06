const DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Western digits to Arabic-Indic digits, with the Arabic decimal mark. */
export const toAr = (v: string | number) =>
  String(v)
    .replace(/\d/g, (d) => DIGITS.charAt(Number(d)))
    .replace(/\./g, "٫");

/** Arabic-Indic digits back to Western digits, for parsing what the user typed. */
export const fromAr = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(DIGITS.indexOf(d))).replace(/٫/g, ".");

/** Keeps only digits (either script) and shows them as Arabic-Indic. */
export const digitsOnly = (s: string) => toAr(fromAr(s).replace(/[^\d]/g, ""));

export const parseNum = (s: string) => {
  const n = Number(fromAr(s));
  return Number.isFinite(n) ? n : 0;
};

export const num = (n: number) =>
  toAr(n.toLocaleString("en-US", { maximumFractionDigits: 2 })).replace(/,/g, "٬");

export const sar = (n: number) => `${num(n)} ر.س`;

/** Short duration: ١ س ٣٥ د */
export const dur = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h && m) return `${num(h)} س ${num(m)} د`;
  if (h) return `${num(h)} س`;
  return `${num(m)} د`;
};

export const minutesWord = (n: number) => {
  if (n === 1) return "دقيقة";
  if (n === 2) return "دقيقتين";
  if (n >= 3 && n <= 10) return `${num(n)} دقائق`;
  return `${num(n)} دقيقة`;
};

/** Spoken duration: ساعتين / ٤٥ دقيقة / ١ س ٣٠ د */
export const durLong = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h && m) return dur(min);
  if (!h) return minutesWord(m);
  if (h === 1) return "ساعة";
  if (h === 2) return "ساعتين";
  return h <= 10 ? `${num(h)} ساعات` : `${num(h)} ساعة`;
};

/** The way people say it: نص ساعة / ساعة ونص / ساعتين */
export const durSpoken = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (m === 30) return h ? `${durLong(h * 60)} ونص` : "نص ساعة";
  if (m === 15 && !h) return "ربع ساعة";
  return durLong(min);
};

export const stopsWord = (n: number) => {
  if (n === 1) return "محطة وحدة";
  if (n === 2) return "محطتين";
  if (n <= 10) return `${num(n)} محطات`;
  return `${num(n)} محطة`;
};

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** اليوم / أمس / ٤ ديسمبر */
export const dayLabel = (iso: string, now = new Date()) => {
  const d = new Date(iso);
  if (sameDay(d, now)) return "اليوم";
  if (sameDay(d, new Date(now.getTime() - 86_400_000))) return "أمس";
  return `${num(d.getDate())} ${MONTHS[d.getMonth()] ?? ""}`;
};

/** اليوم ٩ ص */
export const updatedLabel = (iso: string, now = new Date()) => {
  const d = new Date(iso);
  const h = d.getHours();
  return `${dayLabel(iso, now)} ${num(h % 12 === 0 ? 12 : h % 12)} ${h < 12 ? "ص" : "م"}`;
};
