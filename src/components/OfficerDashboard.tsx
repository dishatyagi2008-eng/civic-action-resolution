import { useMemo, useState } from 'react';
import { AlertTriangle, MapPin, Search } from 'lucide-react';
import {
  CATEGORIES,
  STATUS_STEPS,
  type ComplaintSummary,
  type Department,
  type LanguageCode,
  type UserProfile,
} from '../types/car.ts';
import { useT } from '../lib/i18n.ts';
import { CivicMap } from './CivicMap.tsx';
import {
  deptDisplayName,
  deptNameByIdOrCode,
  formatRelativeDate,
  priorityColorClass,
  StatusText,
} from './StatusMeta.tsx';

export function OfficerDashboard({
  mode,
  user,
  lang,
  complaints,
  departments,
  onOpenComplaint,
}: {
  mode: 'overview' | 'emergency-queue';
  user: UserProfile;
  lang: LanguageCode;
  complaints: ComplaintSummary[];
  departments: Department[];
  onOpenComplaint: (id: number) => void;
}) {
  const t = useT(lang);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [showMap, setShowMap] = useState(false);

  const now = Date.now();
  const emergencyList = useMemo(
    () => complaints.filter((c) => c.isEmergency),
    [complaints],
  );

  const stats = useMemo(() => {
    const overdue = complaints.filter(
      (c) =>
        !['Resolved', 'Closed'].includes(c.status) &&
        c.expectedResolutionAt &&
        new Date(c.expectedResolutionAt).getTime() < now,
    ).length;
    return {
      total: complaints.length,
      newCount: complaints.filter((c) => c.status === 'Submitted').length,
      pending: complaints.filter((c) =>
        ['Received', 'Under Review', 'Awaiting Citizen Information'].includes(c.status),
      ).length,
      inProgress: complaints.filter((c) =>
        ['Assigned', 'In Progress'].includes(c.status),
      ).length,
      resolved: complaints.filter((c) => ['Resolved', 'Closed'].includes(c.status)).length,
      overdue,
      emergency: emergencyList.length,
    };
  }, [complaints, emergencyList.length, now]);

  const filtered = useMemo(() => {
    const base = mode === 'emergency-queue' ? emergencyList : complaints;
    return base.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (categoryFilter && c.category !== categoryFilter) return false;
      if (deptFilter && String(c.departmentId ?? '') !== deptFilter) return false;
      if (q.trim()) {
        const ql = q.toLowerCase();
        return (
          c.ticketId.toLowerCase().includes(ql) ||
          c.title.toLowerCase().includes(ql) ||
          c.areaColony.toLowerCase().includes(ql) ||
          c.city.toLowerCase().includes(ql)
        );
      }
      return true;
    });
  }, [mode, emergencyList, complaints, statusFilter, categoryFilter, deptFilter, q]);

  const mapMarkers = filtered
    .filter((c) => c.latitude != null && c.longitude != null)
    .map((c) => ({
      id: c.id,
      ticketId: c.ticketId,
      title: c.title,
      category: c.category,
      areaColony: c.areaColony,
      city: c.city,
      status: c.status,
      isEmergency: c.isEmergency,
      lat: c.latitude!,
      lng: c.longitude!,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#1D4ED8]">{t.officer.eyebrow}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#12265E] mt-0.5">
            {mode === 'emergency-queue' ? t.officer.titleQueue : t.officer.titleOverview}
          </h1>
          <p className="text-xs font-medium text-[#047857] mt-1">
            {user.departmentId != null
              ? `${t.officer.scopeDeptLabel}: ${
                  (() => {
                    const matched = departments.find((d) => d.id === user.departmentId);
                    return matched ? deptDisplayName(matched, lang) : `#${user.departmentId}`;
                  })()
                }`
              : `${t.officer.scopeDeptLabel}: ${t.officer.scopeAllDepts}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowMap((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#12265E] bg-white border border-slate-300 hover:border-[#1D4ED8] rounded-lg cursor-pointer"
        >
          <MapPin className="w-4 h-4 text-[#1D4ED8]" />
          {showMap ? t.officer.hideMap : t.officer.showMap}
        </button>
      </div>

      {/* Officer KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 border border-slate-200 rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
        {[
          { label: t.stats.totalAssigned, value: stats.total, color: 'text-[#12265E]' },
          { label: t.stats.newCount, value: stats.newCount, color: 'text-[#1D4ED8]' },
          { label: t.stats.pending, value: stats.pending, color: 'text-[#B45309]' },
          { label: t.stats.active, value: stats.inProgress, color: 'text-[#1E40AF]' },
          { label: t.stats.resolved, value: stats.resolved, color: 'text-[#047857]' },
          { label: t.stats.overdue, value: stats.overdue, color: 'text-[#C2410C]' },
          { label: t.stats.emergency, value: stats.emergency, color: 'text-[#DC2626]' },
        ].map((k) => (
          <div key={k.label} className="p-4">
            <p className="text-[11px] text-slate-500">{k.label}</p>
            <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${k.color}`}>
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* Dedicated RED Emergency Queue Banner */}
      {emergencyList.length > 0 && mode !== 'emergency-queue' && (
        <div className="rounded-xl border border-[#DC2626]/40 bg-[#DC2626]/5 overflow-hidden">
          <div className="px-5 py-3 bg-[#DC2626] text-white flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              {t.officer.redBannerTitle} ({emergencyList.length} {t.officer.highPriorityReports})
            </span>
            <span>{t.officer.actionAhead}</span>
          </div>
          <div className="divide-y divide-[#DC2626]/15">
            {emergencyList.slice(0, 4).map((e) => (
              <div
                key={e.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-mono font-bold text-[#DC2626]">
                    {e.ticketId} · {t.officer.highPriority}
                  </p>
                  <p className="text-sm font-semibold text-[#12265E]">{e.title}</p>
                  <p className="text-xs text-slate-600">
                    {e.areaColony}, {e.city} · {t.statuses[e.status] ?? e.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenComplaint(e.id)}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                >
                  {t.officer.respondNow}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {showMap && (
        <CivicMap
          lang={lang}
          markers={mapMarkers}
          onMarkerClick={(m) => onOpenComplaint(Number(m.id))}
          heightClass="h-[340px]"
          zoom={5}
        />
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap gap-2.5 bg-white p-4 rounded-xl border border-slate-200">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.common.search}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
        >
          <option value="">{t.officer.allStatuses}</option>
          {STATUS_STEPS.map((s) => (
            <option key={s} value={s}>
              {t.statuses[s] ?? s}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
        >
          <option value="">{t.officer.allCategories}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t.categories[c] ?? c}
            </option>
          ))}
        </select>
        {user.departmentId == null && (
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
          >
            <option value="">{t.officer.allDepartments}</option>
            {departments.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {deptDisplayName(d, lang)}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Complaint Queue Table */}
      <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-3 px-4 font-semibold">{t.officer.colTicket}</th>
              <th className="py-3 px-4 font-semibold">{t.officer.colComplaintArea}</th>
              <th className="py-3 px-4 font-semibold">{t.officer.colDepartment}</th>
              <th className="py-3 px-4 font-semibold">{t.officer.colPriority}</th>
              <th className="py-3 px-4 font-semibold">{t.officer.colStatus}</th>
              <th className="py-3 px-4 font-semibold">{t.officer.colSla}</th>
              <th className="py-3 px-4 font-semibold text-right">{t.officer.colAction}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-500">
                  {t.common.noData}
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr
                  key={c.id}
                  className={`hover:bg-slate-50/70 ${c.isEmergency ? 'bg-[#DC2626]/[0.04]' : ''}`}
                >
                  <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap text-[#12265E]">
                    {c.ticketId}
                  </td>
                  <td className="py-3 px-4 min-w-[220px]">
                    <p className="font-semibold text-[#12265E]">{c.title}</p>
                    <p className="text-slate-500 mt-0.5">
                      {c.areaColony}, {c.city} · {t.categories[c.category] ?? c.category}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {deptNameByIdOrCode(
                      departments,
                      c.departmentId,
                      c.departmentCode,
                      lang,
                      c.departmentName ?? t.detail.generalCell,
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={priorityColorClass(c.priority, c.isEmergency)}>
                      {c.isEmergency
                        ? t.officer.highPriority
                        : (t.priorities[c.priority] ?? c.priority)}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusText status={c.status} isEmergency={c.isEmergency} lang={lang} />
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatRelativeDate(c.expectedResolutionAt, lang)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenComplaint(c.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        c.isEmergency
                          ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                          : 'bg-[#12265E] text-white hover:bg-[#1E3A8A]'
                      }`}
                    >
                      {t.officer.manage}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
