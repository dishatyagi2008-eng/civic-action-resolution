import type { Department, LanguageCode } from '../types/car.ts';
import { useT } from '../lib/i18n.ts';

export function statusColorClass(status: string, isEmergency?: boolean): string {
  if (isEmergency && status !== 'Resolved' && status !== 'Closed') {
    return 'text-[#DC2626] font-semibold';
  }
  switch (status) {
    case 'Resolved':
    case 'Closed':
      return 'text-[#047857] font-medium';
    case 'In Progress':
    case 'Assigned':
      return 'text-[#1E40AF] font-medium';
    case 'Awaiting Citizen Information':
    case 'Reopened':
      return 'text-[#B45309] font-medium';
    default:
      return 'text-[#12265E] font-medium';
  }
}

export function priorityColorClass(priority: string, isEmergency?: boolean): string {
  if (isEmergency || priority === 'emergency') return 'text-[#DC2626] font-semibold';
  if (priority === 'high') return 'text-[#C2410C] font-semibold';
  if (priority === 'medium') return 'text-[#B45309] font-medium';
  return 'text-slate-600 font-medium';
}

export function StatusText({
  status,
  isEmergency,
  lang,
}: {
  status: string;
  isEmergency?: boolean;
  lang: LanguageCode;
}) {
  const t = useT(lang);
  const label = t.statuses[status] ?? status;
  return (
    <span className={`whitespace-nowrap ${statusColorClass(status, isEmergency)}`}>
      {label}
    </span>
  );
}

export function deptDisplayName(
  dept: Pick<Department, 'nameEn' | 'nameHi' | 'nameHinglish'> | undefined | null,
  lang: LanguageCode,
  fallback?: string,
): string {
  if (!dept) return fallback ?? '';
  if (lang === 'hi') return dept.nameHi || dept.nameEn;
  if (lang === 'hinglish') return dept.nameHinglish || dept.nameEn;
  return dept.nameEn;
}

export function deptNameByIdOrCode(
  departments: Department[],
  id: number | null | undefined,
  code: string | null | undefined,
  lang: LanguageCode,
  fallback?: string,
): string {
  const found =
    departments.find((d) => (id != null && d.id === id) || (code && d.code === code)) ?? null;
  if (found) return deptDisplayName(found, lang);
  return fallback ?? code ?? '';
}

export function formatRelativeDate(
  dateStr: string | null | undefined,
  lang: LanguageCode = 'en',
): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(
  dateStr: string | null | undefined,
  lang: LanguageCode = 'en',
): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LanguageSwitcher({
  lang,
  onChange,
  variant = 'light',
}: {
  lang: LanguageCode;
  onChange: (l: LanguageCode) => void;
  variant?: 'light' | 'dark';
}) {
  const cls =
    variant === 'dark'
      ? 'bg-white/10 text-white border-white/20 focus:ring-teal-400'
      : 'bg-white text-[#12265E] border-slate-200 focus:ring-[#1D4ED8]';

  return (
    <select
      aria-label="Language"
      value={lang}
      onChange={(e) => onChange(e.target.value as LanguageCode)}
      className={`text-xs font-medium rounded-lg border px-2.5 py-1.5 outline-none focus-visible:ring-2 cursor-pointer whitespace-nowrap shrink-0 ${cls}`}
    >
      <option value="en" className="text-[#12265E]">
        English
      </option>
      <option value="hi" className="text-[#12265E]">
        हिन्दी
      </option>
      <option value="hinglish" className="text-[#12265E]">
        Hinglish
      </option>
    </select>
  );
}
