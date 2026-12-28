import { AlertTriangle, BookOpen, FilePlus2, MessageSquare, Search } from 'lucide-react';
import { useState } from 'react';
import type {
  AppRoute,
  ComplaintSummary,
  Department,
  LanguageCode,
  UserProfile,
} from '../types/car.ts';
import { useT } from '../lib/i18n.ts';
import { deptNameByIdOrCode, formatRelativeDate, StatusText } from './StatusMeta.tsx';

export function CitizenDashboard({
  user,
  lang,
  complaints,
  departments = [],
  onNavigate,
  onOpenComplaint,
}: {
  user: UserProfile;
  lang: LanguageCode;
  complaints: ComplaintSummary[];
  departments?: Department[];
  onNavigate: (r: AppRoute) => void;
  onOpenComplaint: (id: number) => void;
}) {
  const t = useT(lang);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const total = complaints.length;
  const pending = complaints.filter((c) =>
    ['Submitted', 'Received', 'Under Review', 'Awaiting Citizen Information'].includes(c.status),
  ).length;
  const inProgress = complaints.filter((c) =>
    ['Assigned', 'In Progress'].includes(c.status),
  ).length;
  const resolved = complaints.filter((c) =>
    ['Resolved', 'Closed'].includes(c.status),
  ).length;
  const emergencies = complaints.filter((c) => c.isEmergency).length;

  const filtered = complaints.filter((c) => {
    if (statusFilter && c.status !== statusFilter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        c.ticketId.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.areaColony.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (t.categories[c.category] ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold text-[#1D4ED8]">
          {t.citizen.workspaceLabel} · {user.city}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#12265E] mt-1">
          {t.citizen.welcomeBack}, {user.fullName.split(' ')[0]}
        </h1>
      </div>

      {/* Three Prominent Main Options */}
      <div className="grid md:grid-cols-3 gap-5">
        <button
          type="button"
          onClick={() => onNavigate('report')}
          className="text-left p-6 rounded-2xl border border-[#1D4ED8]/20 bg-white hover:border-[#1D4ED8] hover:shadow-md hover:shadow-[#1D4ED8]/10 transition-all flex flex-col justify-between cursor-pointer group"
        >
          <div>
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#12265E] to-[#1D4ED8] text-white flex items-center justify-center mb-4">
              <FilePlus2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-[#12265E]">
              {t.citizenCards.reportTitle}
            </h2>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              {t.citizenCards.reportDesc}
            </p>
          </div>
          <span className="mt-5 text-xs font-semibold text-[#1D4ED8] group-hover:underline">
            {t.citizenCards.reportAction} →
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('about')}
          className="text-left p-6 rounded-2xl border border-[#047857]/20 bg-white hover:border-[#047857] hover:shadow-md hover:shadow-[#047857]/10 transition-all flex flex-col justify-between cursor-pointer group"
        >
          <div>
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center mb-4">
              <BookOpen className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-[#12265E]">
              {t.citizenCards.knowTitle}
            </h2>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              {t.citizenCards.knowDesc}
            </p>
          </div>
          <span className="mt-5 text-xs font-semibold text-[#047857] group-hover:underline">
            {t.citizenCards.knowAction} →
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('emergency')}
          className="text-left p-6 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="w-11 h-11 rounded-lg bg-white/15 text-white flex items-center justify-center mb-4">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold">{t.citizenCards.emergencyTitle}</h2>
            <p className="mt-2 text-xs text-white/90 leading-relaxed">
              {t.citizenCards.emergencyDesc}
            </p>
          </div>
          <span className="mt-5 text-xs font-semibold underline">
            {t.citizenCards.emergencyAction} →
          </span>
        </button>
      </div>

      {/* Citizen KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
        {[
          { label: t.stats.total, value: total, color: 'text-[#12265E]' },
          { label: t.stats.pending, value: pending, color: 'text-[#B45309]' },
          { label: t.stats.active, value: inProgress, color: 'text-[#1D4ED8]' },
          { label: t.stats.resolved, value: resolved, color: 'text-[#047857]' },
          { label: t.stats.emergency, value: emergencies, color: 'text-[#DC2626]' },
        ].map((kpi) => (
          <div key={kpi.label} className="p-4 sm:p-5">
            <p className="text-xs text-slate-500">{kpi.label}</p>
            <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${kpi.color}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* My Complaints Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[#12265E]">
            {t.citizen.myComplaints}
          </h2>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.common.search}
                className="pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:border-[#1D4ED8] w-56"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:border-[#1D4ED8]"
            >
              <option value="">{t.citizen.allStatuses}</option>
              {[
                'Submitted',
                'Received',
                'Under Review',
                'Assigned',
                'In Progress',
                'Awaiting Citizen Information',
                'Resolved',
                'Closed',
                'Reopened',
              ].map((s) => (
                <option key={s} value={s}>
                  {t.statuses[s] ?? s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 rounded-xl border border-slate-200 bg-white text-center">
            <p className="text-sm font-medium text-slate-700">
              {complaints.length === 0 ? t.citizen.emptyFirst : t.common.noData}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="mt-4 px-5 py-2 text-xs font-semibold text-white bg-[#12265E] rounded-lg cursor-pointer"
            >
              {t.citizen.reportFirstBtn}
            </button>
          </div>
        ) : (
          <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-200 overflow-hidden">
            {filtered.map((c) => {
              const deptText = deptNameByIdOrCode(
                departments,
                c.departmentId,
                c.departmentCode,
                lang,
                c.departmentName ?? '',
              );
              return (
                <div
                  key={c.id}
                  className={`p-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    c.isEmergency ? 'bg-[#DC2626]/[0.03]' : ''
                  }`}
                >
                  <div className="flex items-start gap-4 min-w-0">
                    {c.images && c.images[0] ? (
                      <img
                        src={c.images[0].dataUrl}
                        alt={c.title}
                        className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono font-medium text-[#12265E]">
                          {c.ticketId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{t.categories[c.category] ?? c.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeDate(c.createdAt, lang)}</span>
                        {c.isEmergency && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#DC2626] font-semibold">
                              {t.citizen.highPriorityEmergency}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-[#12265E] truncate">
                        {c.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {c.areaColony}, {c.city}
                        {deptText ? ` · ${deptText}` : ''}
                        {c.expectedResolutionAt
                          ? ` · ${t.citizen.targetLabel}: ${formatRelativeDate(c.expectedResolutionAt, lang)}`
                          : ''}
                      </p>
                      {c.latestMessage && (
                        <p className="mt-2 text-xs text-slate-700 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                          <span className="truncate">
                            {t.citizen.latestLabel} ({t.roles[c.latestMessage.senderRole] ?? c.latestMessage.senderRole}):{' '}
                            {c.latestMessage.body}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between lg:flex-col lg:items-end gap-2 shrink-0">
                    <span className="text-xs">
                      <StatusText status={c.status} isEmergency={c.isEmergency} lang={lang} />
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenComplaint(c.id)}
                      className="px-4 py-1.5 text-xs font-semibold text-[#12265E] bg-white border border-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {t.common.viewDetails}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
