import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Download,
  Printer,
  Shield,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import type {
  AnalyticsPayload,
  ComplaintSummary,
  Department,
  LanguageCode,
  UserProfile,
} from '../types/car.ts';
import { apiFetch } from '../lib/firebase.ts';
import { useT } from '../lib/i18n.ts';
import { CivicMap } from './CivicMap.tsx';
import { deptDisplayName, formatDateTime } from './StatusMeta.tsx';

const CHART_COLORS = ['#12265E', '#1D4ED8', '#047857', '#F59E0B', '#DC2626', '#2563EB', '#059669'];

export function CommissionerDashboard({
  mode,
  user,
  lang,
  complaints,
  departments,
  onOpenComplaint,
}: {
  mode: 'overview' | 'analytics' | 'reports';
  user: UserProfile;
  lang: LanguageCode;
  complaints: ComplaintSummary[];
  departments: Department[];
  onOpenComplaint: (id: number) => void;
}) {
  const t = useT(lang);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [aiInsights, setAiInsights] = useState<{
    headline: string;
    findings: string[];
    actionItems: string[];
  } | null>(null);
  const [slaReport, setSlaReport] = useState<{
    summary: string;
    recommendations: Array<{
      ticketId: string;
      title: string;
      hoursOpen: number;
      slaHours: number;
      urgency: string;
      recommendation: string;
    }>;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: number;
      actorName: string | null;
      actorRole: string;
      action: string;
      targetType: string;
      targetId: string;
      createdAt: string;
    }>
  >([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'officer' | 'commissioner'>('officer');
  const [inviteDeptId, setInviteDeptId] = useState(
    user.departmentId != null ? String(user.departmentId) : '',
  );
  const [generatedInvite, setGeneratedInvite] = useState<{
    inviteCode: string;
    email: string;
  } | null>(null);
  const [busyAi, setBusyAi] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/analytics')
      .then((r) => r.json())
      .then((d) => setAnalytics(d))
      .catch(() =>
        setError(
          lang === 'hi'
            ? 'शहर-व्यापी विश्लेषण लोड नहीं हो सका।'
            : lang === 'hinglish'
              ? 'City-wide analytics load nahi ho saka.'
              : 'Unable to load city-wide analytics.',
        ),
      );

    apiFetch('/api/audit-logs')
      .then((r) => (r.ok ? r.json() : { logs: [] }))
      .then((d) => setAuditLogs(d.logs ?? []))
      .catch(() => {});
  }, [complaints.length, lang]);

  const handleRunInsights = async () => {
    setBusyAi(true);
    setError('');
    try {
      const res = await apiFetch('/api/ai/analytics-insights', {
        method: 'POST',
        body: JSON.stringify({ language: lang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Insights failed.');
      setAiInsights(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setBusyAi(false);
    }
  };

  const handleRunSlaMonitor = async () => {
    setBusyAi(true);
    setError('');
    try {
      const res = await apiFetch('/api/ai/monitor-resolutions', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Monitoring failed.');
      setSlaReport(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setBusyAi(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch('/api/staff/invites', {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail,
          role: inviteRole,
          departmentId:
            user.departmentId != null
              ? user.departmentId
              : inviteDeptId
                ? Number(inviteDeptId)
                : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate invite.');
      setGeneratedInvite({ inviteCode: data.inviteCode, email: data.email });
      setInviteEmail('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    }
  };

  const handleExportCsv = async () => {
    const res = await apiFetch('/api/reports/export');
    if (!res.ok) {
      setError(
        lang === 'hi'
          ? 'सीएसवी रिपोर्ट डाउनलोड नहीं हो सकी।'
          : lang === 'hinglish'
            ? 'CSV report export nahi ho saki.'
            : 'Unable to export CSV report.',
      );
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CAR-municipal-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = analytics?.summary ?? {
    total: 0,
    pending: 0,
    resolved: 0,
    emergency: 0,
    overdue: 0,
    avgResolutionHours: 0,
  };

  const categoryChartData = useMemo(
    () =>
      (analytics?.categoryData ?? []).map((item) => ({
        ...item,
        label: t.categories[item.name] ?? item.name,
      })),
    [analytics?.categoryData, t.categories],
  );

  const departmentChartData = useMemo(
    () =>
      (analytics?.departmentData ?? []).map((item) => {
        const dept = departments.find((d) => d.code === item.code);
        const fullName = dept ? deptDisplayName(dept, lang) : item.code;
        return {
          ...item,
          displayLabel: lang === 'hi' ? fullName.slice(0, 12) : item.code,
          fullName,
        };
      }),
    [analytics?.departmentData, departments, lang],
  );

  const statusChartData = useMemo(
    () =>
      (analytics?.statusData ?? []).map((item) => ({
        ...item,
        label: t.statuses[item.name] ?? item.name,
      })),
    [analytics?.statusData, t.statuses],
  );

  const mapMarkers = complaints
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

  const hourUnit = lang === 'hi' ? 'घं.' : 'h';

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#1D4ED8]">{t.commissioner.eyebrow}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#12265E] mt-0.5">
            {mode === 'analytics'
              ? t.commissioner.titleAnalytics
              : mode === 'reports'
                ? t.commissioner.titleReports
                : t.commissioner.titleOverview}
          </h1>
          <p className="text-xs font-medium text-[#047857] mt-1">
            {user.departmentId != null
              ? `${t.commissioner.scopeDeptLabel}: ${
                  (() => {
                    const matched = departments.find((d) => d.id === user.departmentId);
                    return matched ? deptDisplayName(matched, lang) : `#${user.departmentId}`;
                  })()
                }`
              : t.commissioner.scopeCityWide}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#12265E] bg-white border border-slate-300 hover:border-[#1D4ED8] rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#1D4ED8]" />
            {t.common.exportCsv}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t.common.printPdf}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-[#DC2626]/5 border border-[#DC2626]/25 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Command Centre KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-slate-200 rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
        {[
          { label: t.stats.total, value: summary.total, color: 'text-[#12265E]' },
          { label: t.stats.pending, value: summary.pending, color: 'text-[#B45309]' },
          { label: t.stats.resolved, value: summary.resolved, color: 'text-[#047857]' },
          { label: t.stats.emergency, value: summary.emergency, color: 'text-[#DC2626]' },
          { label: t.stats.overdue, value: summary.overdue, color: 'text-[#C2410C]' },
          {
            label: t.stats.avgTime,
            value: `${summary.avgResolutionHours}${hourUnit}`,
            color: 'text-[#1D4ED8]',
          },
        ].map((k) => (
          <div key={k.label} className="p-5">
            <p className="text-xs text-slate-500">{k.label}</p>
            <p className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${k.color}`}>
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* AI Agents 6 & 7 Executive Controls */}
      <div className="grid lg:grid-cols-2 gap-5 no-print">
        <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#12265E] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
              {t.commissioner.analyticsAgentTitle}
            </h2>
            <button
              type="button"
              disabled={busyAi}
              onClick={handleRunInsights}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer shrink-0"
            >
              {t.commissioner.generateInsights}
            </button>
          </div>
          {aiInsights ? (
            <div className="text-xs space-y-2 pt-2 border-t border-slate-100">
              <p className="font-semibold text-[#12265E]">{aiInsights.headline}</p>
              <ul className="list-disc list-inside text-slate-600 space-y-1">
                {aiInsights.findings.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
              <p className="font-semibold text-[#1D4ED8] pt-1">
                {t.commissioner.recommendedActions}
              </p>
              <ul className="list-disc list-inside text-slate-700 space-y-1">
                {aiInsights.actionItems.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-slate-500">{t.commissioner.analyticsIdle}</p>
          )}
        </div>

        <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#12265E] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
              {t.commissioner.slaAgentTitle}
            </h2>
            <button
              type="button"
              disabled={busyAi}
              onClick={handleRunSlaMonitor}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer shrink-0"
            >
              {t.commissioner.scanOverdue}
            </button>
          </div>
          {slaReport ? (
            <div className="text-xs space-y-2 pt-2 border-t border-slate-100">
              <p className="text-slate-700">{slaReport.summary}</p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {slaReport.recommendations.map((rec) => (
                  <div
                    key={rec.ticketId}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                  >
                    <p className="font-mono font-semibold text-[#DC2626]">
                      {rec.ticketId} · {rec.urgency.toUpperCase()} ({rec.hoursOpen}
                      {hourUnit} / {rec.slaHours}
                      {hourUnit})
                    </p>
                    <p className="text-slate-700 mt-0.5">{rec.recommendation}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">{t.commissioner.slaIdle}</p>
          )}
        </div>
      </div>

      {/* Charts Grid */}
      {analytics && mode !== 'reports' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-xl border border-slate-200 bg-white">
            <h3 className="text-sm font-bold text-[#12265E] mb-4">
              {t.commissioner.chartCategory}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={140}
                    tick={{ fontSize: 10 }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="value"
                    name={t.commissioner.legendComplaints}
                    fill="#1D4ED8"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-6 rounded-xl border border-slate-200 bg-white">
            <h3 className="text-sm font-bold text-[#12265E] mb-4">
              {t.commissioner.chartDepartment}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="displayLabel" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullName ?? ''
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="total"
                    name={t.commissioner.legendTotal}
                    fill="#12265E"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="resolved"
                    name={t.commissioner.legendResolved}
                    fill="#047857"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="overdue"
                    name={t.commissioner.legendOverdue}
                    fill="#DC2626"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-6 rounded-xl border border-slate-200 bg-white">
            <h3 className="text-sm font-bold text-[#12265E] mb-4">
              {t.commissioner.chartArea}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.areaData.slice(0, 8)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="area" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="total"
                    name={t.commissioner.legendComplaints}
                    fill="#2563EB"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="resolved"
                    name={t.commissioner.legendResolved}
                    fill="#059669"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-6 rounded-xl border border-slate-200 bg-white">
            <h3 className="text-sm font-bold text-[#12265E] mb-4">
              {t.commissioner.chartStatus}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    outerRadius={82}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {statusChartData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* City-Wide Interactive Map */}
      {mode === 'overview' && (
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-[#12265E]">
            {t.commissioner.cityMapTitle}
          </h2>
          <CivicMap
            lang={lang}
            markers={mapMarkers}
            onMarkerClick={(m) => onOpenComplaint(Number(m.id))}
            heightClass="h-[340px]"
            zoom={5}
          />
        </div>
      )}

      {/* Commissioner-Only Staff Provisioning & Security Audit Logs */}
      <div className="grid lg:grid-cols-12 gap-6 no-print">
        <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
          <h2 className="text-sm font-bold text-[#12265E] flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
            {t.commissioner.inviteTitle}
          </h2>
          <p className="text-xs text-slate-600">{t.commissioner.inviteDesc}</p>
          <form onSubmit={handleCreateInvite} className="space-y-3">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="officer.name@city.gov.in"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-600">
                {t.commissioner.inviteRoleLabel}
              </label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'officer' | 'commissioner')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="officer">{t.commissioner.inviteRoleOfficer}</option>
                <option value="commissioner">{t.commissioner.inviteRoleComm}</option>
              </select>
            </div>
            <select
              value={user.departmentId != null ? String(user.departmentId) : inviteDeptId}
              disabled={user.departmentId != null}
              onChange={(e) => setInviteDeptId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-600"
            >
              {user.departmentId == null && (
                <option value="">{t.commissioner.inviteAllDepts}</option>
              )}
              {departments
                .filter((d) => user.departmentId == null || d.id === user.departmentId)
                .map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {deptDisplayName(d, lang)}
                  </option>
                ))}
            </select>
            <p className="text-[11px] text-slate-500 leading-snug">
              {t.commissioner.inviteDeptScopeNote}
            </p>
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
            >
              {t.commissioner.inviteBtn}
            </button>
          </form>

          {generatedInvite && (
            <div className="p-3.5 rounded-lg bg-[#047857]/5 border border-[#047857]/30 text-xs">
              <p className="font-semibold text-[#047857]">
                {t.commissioner.inviteCreatedFor} {generatedInvite.email}
              </p>
              <p className="font-mono text-sm font-bold text-[#12265E] mt-1 select-all">
                {generatedInvite.inviteCode}
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 bg-white space-y-3">
          <h2 className="text-sm font-bold text-[#12265E] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#12265E]" />
            {t.commissioner.auditTitle}
          </h2>
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 px-3">{t.commissioner.colAction}</th>
                  <th className="py-2 px-3">{t.commissioner.colActor}</th>
                  <th className="py-2 px-3">{t.commissioner.colTarget}</th>
                  <th className="py-2 px-3 text-right">{t.commissioner.colTime}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 px-3 font-medium text-[#12265E]">{l.action}</td>
                    <td className="py-2 px-3 text-slate-600">
                      {l.actorName ?? t.commissioner.system} (
                      {t.roles[l.actorRole] ?? l.actorRole})
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500">{l.targetId}</td>
                    <td className="py-2 px-3 font-mono text-right text-slate-400 whitespace-nowrap">
                      {formatDateTime(l.createdAt, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
