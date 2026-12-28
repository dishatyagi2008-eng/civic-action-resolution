import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Construction,
  Droplets,
  Flame,
  HeartPulse,
  LocateFixed,
  Phone,
  ShieldAlert,
  Sparkles,
  Upload,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import {
  CATEGORIES,
  type AppRoute,
  type LanguageCode,
  type MunicipalArea,
  type UserProfile,
} from '../types/car.ts';
import { apiFetch } from '../lib/firebase.ts';
import { useT } from '../lib/i18n.ts';
import { CivicMap } from './CivicMap.tsx';
import { formatDateTime } from './StatusMeta.tsx';

interface DraftAttachment {
  fileName: string;
  mimeType: string;
  dataUrl: string;
  kind: 'evidence' | 'document';
}

interface AiDraftAnalysis {
  classification?: {
    suggestedCategory: string;
    suggestedDepartmentCode: string;
    departmentName: string;
    suggestedPriority: 'low' | 'medium' | 'high' | 'emergency';
    rationale: string;
  };
  emergency?: {
    isLikelyEmergency: boolean;
    severity: string;
    riskFlags: string[];
    immediateAdvice: string;
    recommend112: boolean;
  };
  routing?: {
    matchedAreaName: string | null;
    jurisdictionNote: string;
  };
  duplicates?: {
    potentialDuplicates: Array<{
      ticketId: string;
      title: string;
      status: string;
      reason: string;
      similarityScore: number;
    }>;
    summary: string;
  };
}

const EMERGENCY_ISSUE_KEYS = [
  { key: 'fire', icon: Flame },
  { key: 'water', icon: Droplets },
  { key: 'electric', icon: Zap },
  { key: 'drainage', icon: Waves },
  { key: 'road', icon: Construction },
  { key: 'sanitation', icon: HeartPulse },
  { key: 'property', icon: Building2 },
  { key: 'other', icon: ShieldAlert },
] as const;

type EmergencyIssueKey = (typeof EMERGENCY_ISSUE_KEYS)[number]['key'];

export function ComplaintForm({
  isEmergencyMode,
  user,
  lang,
  areas,
  onSubmitted,
  onNavigate,
}: {
  isEmergencyMode: boolean;
  user: UserProfile;
  lang: LanguageCode;
  areas: MunicipalArea[];
  onSubmitted: (complaintId: number) => void;
  onNavigate: (r: AppRoute) => void;
}) {
  const t = useT(lang);

  // One-tap Emergency state
  const [selectedIssueKey, setSelectedIssueKey] = useState<EmergencyIssueKey>('fire');
  const [quickNote, setQuickNote] = useState('');

  // Standard complaint state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(
    isEmergencyMode ? 'Fire-related Infrastructure Hazards' : 'Water Leakage',
  );
  const [city, setCity] = useState(user.city || 'New Delhi');
  const [areaColony, setAreaColony] = useState(user.areaColony || '');
  const [landmark, setLandmark] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'emergency'>(
    isEmergencyMode ? 'emergency' : 'medium',
  );
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsState, setGpsState] = useState<'idle' | 'requesting' | 'captured' | 'denied' | 'unsupported'>('idle');
  const [attachments, setAttachments] = useState<DraftAttachment[]>([]);
  const [suggestedDeptCode, setSuggestedDeptCode] = useState<string | undefined>(undefined);
  const [aiAnalysis, setAiAnalysis] = useState<AiDraftAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<{
    mode: 'normal' | 'emergency';
    matches: Array<{
      id: number;
      ticketId: string;
      title: string;
      category: string;
      areaColony: string;
      city: string;
      status: string;
      similarityScore: number;
      reason: string;
      canOpen: boolean;
    }>;
  } | null>(null);
  const [receipt, setReceipt] = useState<{
    complaintId: number;
    ticketId: string;
    submittedAt: string;
    suggestedDepartment: string;
    suggestedDepartmentHi?: string;
    suggestedDepartmentHinglish?: string;
    slaHours: number;
    isEmergency: boolean;
  } | null>(null);

  const requestLiveLocation = () => {
    if (!navigator.geolocation) {
      setGpsState('unsupported');
      return;
    }
    setGpsState('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Math.round(pos.coords.latitude * 1000000) / 1000000,
          lng: Math.round(pos.coords.longitude * 1000000) / 1000000,
        });
        setGpsAccuracy(
          Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
        );
        setGpsState('captured');
      },
      () => {
        setGpsAccuracy(null);
        setGpsState('denied');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  // Automatically attempt live GPS capture in background on One-Tap Emergency mode (non-blocking)
  useEffect(() => {
    if (!isEmergencyMode) return;
    requestLiveLocation();
  }, [isEmergencyMode]);

  const handleCaptureGps = () => {
    requestLiveLocation();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files.slice(0, 4 - attachments.length)) {
      if (file.size > 1.8 * 1024 * 1024) {
        setError(`${file.name} ${t.form.errFileSize}`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? '');
        setAttachments((prev) => [
          ...prev.slice(0, 3),
          {
            fileName: file.name,
            mimeType: file.type || 'image/jpeg',
            dataUrl,
            kind: file.type === 'application/pdf' ? 'document' : 'evidence',
          },
        ]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleAiAnalyze = async () => {
    if (title.trim().length < 4 || description.trim().length < 6) {
      setError(t.form.errNeedDetails);
      return;
    }
    setError('');
    setAnalyzing(true);
    try {
      const res = await apiFetch('/api/ai/analyze-draft', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          category,
          city,
          areaColony,
          landmark,
          isEmergency: isEmergencyMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.form.errNeedDetails);
      setAiAnalysis(data);
      if (data.classification?.suggestedDepartmentCode) {
        setSuggestedDeptCode(data.classification.suggestedDepartmentCode);
      }
      if (!isEmergencyMode && data.classification?.suggestedCategory) {
        setCategory(data.classification.suggestedCategory);
      }
      if (data.emergency?.isLikelyEmergency) {
        setPriority('emergency');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setAnalyzing(false);
    }
  };

  // Single-click emergency submission straight to Municipal Commissioner & RED Emergency Queue
  const handleOneTapEmergencySubmit = async (confirmDuplicate = false) => {
    setError('');
    setNotice('');
    setSubmitting(true);
    const chosen = t.emergencyQuick.issues[selectedIssueKey];
    const trimmedNote = quickNote.trim();
    const autoTitle = trimmedNote
      ? `${chosen.label}: ${trimmedNote.slice(0, 80)}`
      : `${chosen.label} — ${user.areaColony || user.city || ''}`.trim();
    const autoDesc = trimmedNote
      ? `${chosen.label} (${chosen.desc}). ${trimmedNote}`
      : `${chosen.label} — ${chosen.desc}. ${t.emergencyQuick.commissionerNotified}.`;

    try {
      const res = await apiFetch('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          title: autoTitle,
          description: autoDesc,
          category: chosen.category,
          city: user.city || 'New Delhi',
          areaColony: user.areaColony || user.city || 'City Center',
          landmark: trimmedNote.slice(0, 120),
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          priority: 'emergency',
          isEmergency: true,
          confirmDuplicate,
          attachments,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === 'DUPLICATE_DETECTED') {
        setDuplicateWarning({ mode: 'emergency', matches: data.duplicates ?? [] });
        return;
      }
      if (!res.ok) throw new Error(data.error || t.common.noData);
      setDuplicateWarning(null);
      setReceipt({
        complaintId: data.complaint.id,
        ticketId: data.receipt.ticketId,
        submittedAt: data.receipt.submittedAt,
        suggestedDepartment: data.receipt.suggestedDepartment,
        suggestedDepartmentHi: data.receipt.suggestedDepartmentHi,
        suggestedDepartmentHinglish: data.receipt.suggestedDepartmentHinglish,
        slaHours: data.receipt.slaHours,
        isEmergency: true,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setSubmitting(false);
    }
  };

  const submitNormalComplaint = async (confirmDuplicate = false) => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          category,
          city,
          areaColony,
          landmark,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          priority: isEmergencyMode ? 'emergency' : priority,
          isEmergency: isEmergencyMode || priority === 'emergency',
          suggestedDepartmentCode: suggestedDeptCode,
          confirmDuplicate,
          attachments,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === 'DUPLICATE_DETECTED') {
        setDuplicateWarning({ mode: 'normal', matches: data.duplicates ?? [] });
        return;
      }
      if (!res.ok) throw new Error(data.error || t.common.noData);
      setDuplicateWarning(null);
      setReceipt({
        complaintId: data.complaint.id,
        ticketId: data.receipt.ticketId,
        submittedAt: data.receipt.submittedAt,
        suggestedDepartment: data.receipt.suggestedDepartment,
        suggestedDepartmentHi: data.receipt.suggestedDepartmentHi,
        suggestedDepartmentHinglish: data.receipt.suggestedDepartmentHinglish,
        slaHours: data.receipt.slaHours,
        isEmergency: data.receipt.isEmergency,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitNormalComplaint(false);
  };

  const DuplicateErrorBanner = duplicateWarning ? (
    <div className="p-5 rounded-xl border-2 border-amber-500 bg-amber-50 space-y-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-bold text-amber-950">{t.form.duplicateAlert.title}</h3>
          <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">
            {t.form.duplicateAlert.subtitle}
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {duplicateWarning.matches.map((m) => (
          <li
            key={m.ticketId}
            className="p-3 rounded-lg bg-white border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0">
              <p className="font-mono font-bold text-[#12265E]">
                {m.ticketId}{' '}
                <span className="font-sans font-semibold text-amber-700">
                  ({Math.round(m.similarityScore * 100)}% {t.form.duplicateAlert.matchLabel})
                </span>
              </p>
              <p className="font-semibold text-slate-800 mt-0.5">{m.title}</p>
              <p className="text-slate-600 mt-0.5">
                {m.areaColony}, {m.city} · {t.form.duplicateAlert.statusLabel}:{' '}
                {t.statuses[m.status] ?? m.status} · {m.reason}
              </p>
            </div>
            {m.canOpen && (
              <button
                type="button"
                onClick={() => onSubmitted(m.id)}
                className="px-3 py-1.5 text-[11px] font-semibold text-[#1D4ED8] bg-[#1D4ED8]/10 hover:bg-[#1D4ED8]/20 rounded-md cursor-pointer whitespace-nowrap"
              >
                {t.form.duplicateAlert.viewExistingBtn}
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-3 pt-1">
        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            if (duplicateWarning.mode === 'emergency') {
              void handleOneTapEmergencySubmit(true);
            } else {
              void submitNormalComplaint(true);
            }
          }}
          className="px-4 py-2 text-xs font-bold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer disabled:opacity-60"
        >
          {submitting ? t.form.submitting : t.form.duplicateAlert.submitAnywayBtn}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            setDuplicateWarning(null);
            setNotice(t.form.duplicateAlert.stoppedMsg);
          }}
          className="px-4 py-2 text-xs font-bold text-amber-950 bg-white border border-amber-400 hover:bg-amber-100 rounded-lg cursor-pointer"
        >
          {t.form.duplicateAlert.stopDuplicateBtn}
        </button>
      </div>
    </div>
  ) : null;

  const localizedReceiptDept = receipt
    ? lang === 'hi'
      ? receipt.suggestedDepartmentHi || receipt.suggestedDepartment
      : lang === 'hinglish'
        ? receipt.suggestedDepartmentHinglish || receipt.suggestedDepartment
        : receipt.suggestedDepartment
    : '';

  if (receipt) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center gap-3 mb-4">
          <CheckCircle2
            className={`w-8 h-8 shrink-0 ${receipt.isEmergency ? 'text-[#DC2626]' : 'text-[#047857]'}`}
          />
          <div>
            <p className="text-xs font-semibold text-[#1D4ED8]">
              {receipt.isEmergency ? t.emergencyQuick.receiptSubtitle : t.form.receiptEyebrow}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#12265E]">
              {receipt.isEmergency ? t.emergencyQuick.receiptTitle : t.form.receiptSuccess}
            </h2>
          </div>
        </div>

        {receipt.isEmergency && (
          <div className="mt-4 p-4 rounded-lg bg-[#DC2626] text-white text-sm font-semibold">
            {t.emergencyQuick.commissionerNotified}
          </div>
        )}

        <div className="mt-6 p-5 rounded-lg bg-[#F2F6FC] border border-slate-200 grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">{t.form.complaintId}</p>
            <p className="font-mono font-bold text-[#12265E] mt-0.5">{receipt.ticketId}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t.form.timestamp}</p>
            <p className="font-medium text-[#12265E] mt-0.5">
              {formatDateTime(receipt.submittedAt, lang)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t.form.routedDepartment}</p>
            <p className="font-medium text-[#12265E] mt-0.5">{localizedReceiptDept}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t.form.targetSla}</p>
            <p className="font-mono font-medium text-[#1D4ED8] mt-0.5">
              {receipt.slaHours} {t.form.hours}
            </p>
          </div>
        </div>

        {receipt.isEmergency && (
          <div className="mt-4 p-4 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 text-xs text-[#DC2626]">
            {t.common.emergencyBanner}
          </div>
        )}

        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onSubmitted(receipt.complaintId)}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
          >
            {t.form.trackAndMessage}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-5 py-2.5 text-sm font-semibold text-[#12265E] bg-white border border-slate-300 rounded-lg cursor-pointer"
          >
            {t.form.printReceipt}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-4 py-2.5 text-sm text-slate-600 hover:text-[#12265E] cursor-pointer"
          >
            {t.form.returnDashboard}
          </button>
        </div>
      </div>
    );
  }

  // ONE-TAP EMERGENCY REPORTING FLOW (fast, minimal, straight to Commissioner)
  if (isEmergencyMode) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <p className="text-xs font-semibold text-[#DC2626]">{t.emergencyQuick.eyebrow}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#12265E] mt-1">
            {t.emergencyQuick.title}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            {t.emergencyQuick.subtitle}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#DC2626] text-white flex items-start gap-3">
          <Phone className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold">{t.emergencyQuick.alert112Title}</p>
            <p className="text-white/90 text-xs mt-0.5">{t.emergencyQuick.alert112Desc}</p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#DC2626]/5 border border-[#DC2626]/25 text-xs text-[#DC2626] font-medium">
            {error}
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-lg bg-[#047857]/5 border border-[#047857]/30 text-xs text-[#047857] font-medium">
            {notice}
          </div>
        )}

        {DuplicateErrorBanner}

        <div className="rounded-xl border-2 border-[#DC2626]/30 bg-white p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-sm font-bold text-[#12265E] mb-3">
              {t.emergencyQuick.choosePrompt}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {EMERGENCY_ISSUE_KEYS.map(({ key, icon: Icon }) => {
                const info = t.emergencyQuick.issues[key];
                const active = selectedIssueKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedIssueKey(key)}
                    className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col gap-2 ${
                      active
                        ? 'border-[#DC2626] bg-[#DC2626]/5 text-[#DC2626] shadow-sm'
                        : 'border-slate-200 bg-white text-[#12265E] hover:border-[#DC2626]/40'
                    }`}
                  >
                    <Icon
                      className={`w-6 h-6 shrink-0 ${active ? 'text-[#DC2626]' : 'text-slate-600'}`}
                    />
                    <span className="text-xs font-bold leading-snug">{info.label}</span>
                    <span className="text-[11px] text-slate-500 leading-tight">{info.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <LocateFixed
                  className={`w-4 h-4 shrink-0 ${
                    gpsState === 'captured' && gpsAccuracy != null
                      ? 'text-[#047857]'
                      : gpsState === 'denied'
                        ? 'text-[#DC2626]'
                        : 'text-[#1D4ED8]'
                  }`}
                />
                <span>
                  {gpsState === 'captured' && coords
                    ? `${t.emergencyQuick.gpsCaptured}: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}${
                        gpsAccuracy != null ? ` (±${gpsAccuracy}m)` : ''
                      }`
                    : gpsState === 'requesting'
                      ? t.emergencyQuick.gpsAuto
                      : gpsState === 'denied'
                        ? t.emergencyQuick.gpsPermissionDenied
                        : `${t.emergencyQuick.gpsFallback} (${user.areaColony || user.city})`}
                </span>
              </span>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] bg-white border border-slate-300 hover:border-[#1D4ED8] rounded-md cursor-pointer whitespace-nowrap"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {t.emergencyQuick.refreshGps}
              </button>
            </div>

            {coords && (
              <CivicMap
                lang={lang}
                interactivePinMode
                isLiveGpsPin={gpsState === 'captured' && gpsAccuracy != null}
                selectedLocation={coords}
                onSelectLocation={(c) => {
                  setCoords(c);
                  setGpsAccuracy(null);
                  setGpsState('captured');
                }}
                heightClass="h-[210px]"
                zoom={16}
              />
            )}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-500">{t.emergencyQuick.optionalLabel}</p>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder={t.emergencyQuick.notePlaceholder}
                className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#DC2626]"
              />
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#12265E] bg-slate-50 border border-dashed border-slate-300 hover:border-[#DC2626] rounded-lg cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4 text-[#DC2626]" />
                {t.emergencyQuick.attachPhoto}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((att, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-lg border border-slate-200 bg-slate-50 p-1 flex items-center gap-2"
                  >
                    <img
                      src={att.dataUrl}
                      alt={att.fileName}
                      className="w-10 h-10 rounded object-cover"
                    />
                    <span className="text-xs text-slate-700 max-w-[120px] truncate pr-5">
                      {att.fileName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 text-slate-500 hover:text-[#DC2626] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleOneTapEmergencySubmit(false)}
            className="w-full py-4 px-6 text-base font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] active:scale-[0.99] transition-all rounded-xl shadow-md flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
          >
            <AlertTriangle className="w-5 h-5 shrink-0" />
            {submitting ? t.emergencyQuick.sendingBtn : t.emergencyQuick.oneTapBtn}
          </button>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-xs font-medium text-slate-500 hover:text-[#12265E] underline cursor-pointer"
            >
              {t.common.cancel}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const gpsText =
    gpsState === 'unsupported'
      ? t.form.gpsUnsupported
      : gpsState === 'requesting'
        ? t.form.gpsRequesting
        : gpsState === 'denied'
          ? t.form.gpsDenied
          : gpsState === 'captured' && coords
            ? `${t.form.gpsCaptured}: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}${
                gpsAccuracy != null ? ` (±${gpsAccuracy}m)` : ''
              }`
            : coords
              ? `${t.form.gpsPin}: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
              : t.form.gpsDefault;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#1D4ED8]">{t.form.eyebrow}</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#12265E] mt-1">
          {t.form.title}
        </h1>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-[#DC2626]/5 border border-[#DC2626]/25 text-xs text-[#DC2626] font-medium">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-lg bg-[#047857]/5 border border-[#047857]/30 text-xs text-[#047857] font-medium">
          {notice}
        </div>
      )}

      {DuplicateErrorBanner}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.form.titleLabel}
            </label>
            <input
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.form.titlePh}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.form.descLabel}
            </label>
            <textarea
              required
              minLength={10}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.form.descPh}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.form.categoryLabel}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white outline-none focus:border-[#1D4ED8]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t.categories[c] ?? c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.form.priorityLabel}
            </label>
            <select
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as 'low' | 'medium' | 'high' | 'emergency')
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white outline-none focus:border-[#1D4ED8]"
            >
              <option value="low">{t.form.priorityLow}</option>
              <option value="medium">{t.form.priorityMedium}</option>
              <option value="high">{t.form.priorityHigh}</option>
              <option value="emergency">{t.form.priorityEmergency}</option>
            </select>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#12265E] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
                {t.form.aiBoxTitle}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{t.form.aiBoxSubtitle}</p>
            </div>
            <button
              type="button"
              disabled={analyzing}
              onClick={handleAiAnalyze}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {analyzing ? t.form.aiRunningBtn : t.form.aiRunBtn}
            </button>
          </div>

          {aiAnalysis && (
            <div className="mt-4 pt-4 border-t border-slate-200 grid sm:grid-cols-2 gap-4 text-xs">
              {aiAnalysis.classification && (
                <div>
                  <p className="font-semibold text-[#12265E]">{t.form.aiSuggestedDept}</p>
                  <p className="text-[#1D4ED8] font-medium mt-0.5">
                    {aiAnalysis.classification.departmentName} (
                    {aiAnalysis.classification.suggestedDepartmentCode})
                  </p>
                  <p className="text-slate-600 mt-1">{aiAnalysis.classification.rationale}</p>
                </div>
              )}
              {aiAnalysis.emergency && (
                <div>
                  <p className="font-semibold text-[#12265E]">{t.form.aiEmergencyAssess}</p>
                  <p
                    className={`font-medium mt-0.5 ${
                      aiAnalysis.emergency.isLikelyEmergency
                        ? 'text-[#DC2626]'
                        : 'text-[#047857]'
                    }`}
                  >
                    {t.form.aiSeverity}: {aiAnalysis.emergency.severity.toUpperCase()}
                  </p>
                  <p className="text-slate-600 mt-1">{aiAnalysis.emergency.immediateAdvice}</p>
                </div>
              )}
              {aiAnalysis.duplicates &&
                aiAnalysis.duplicates.potentialDuplicates.length > 0 && (
                  <div className="sm:col-span-2 p-3 rounded-lg border border-amber-300 bg-amber-50">
                    <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" />
                      {t.form.aiDupTitle}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-amber-900">
                      {aiAnalysis.duplicates.potentialDuplicates.map((d) => (
                        <li key={d.ticketId}>
                          <span className="font-mono font-semibold">{d.ticketId}</span> —{' '}
                          {d.title} ({t.statuses[d.status] ?? d.status}): {d.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.form.cityLabel}
              </label>
              <input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.form.areaLabel}
              </label>
              <input
                required
                list="car-areas-list"
                value={areaColony}
                onChange={(e) => setAreaColony(e.target.value)}
                placeholder={t.form.areaPh}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
              />
              <datalist id="car-areas-list">
                {areas.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.city} — {a.zone}
                  </option>
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.form.landmarkLabel}
              </label>
              <input
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder={t.form.landmarkPh}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleCaptureGps}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#12265E] bg-white border border-slate-300 hover:border-[#1D4ED8] rounded-lg cursor-pointer"
            >
              <LocateFixed className="w-4 h-4 text-[#1D4ED8]" />
              {t.common.useGps}
            </button>
            <span className="text-xs text-slate-500 font-mono tabular-nums">{gpsText}</span>
          </div>

          <CivicMap
            lang={lang}
            interactivePinMode
            isLiveGpsPin={gpsState === 'captured' && gpsAccuracy != null}
            selectedLocation={coords}
            onSelectLocation={(c) => {
              setCoords(c);
              setGpsAccuracy(null);
              setGpsState('captured');
            }}
            heightClass="h-[280px]"
          />
        </div>

        <div className="space-y-3">
          <label className="block text-xs font-medium text-slate-700">{t.form.photosLabel}</label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#12265E] bg-slate-50 border border-dashed border-slate-300 hover:border-[#1D4ED8] rounded-lg cursor-pointer">
              <Upload className="w-4 h-4 text-[#1D4ED8]" />
              {t.common.uploadImage}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                multiple
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-1">
              {attachments.map((att, idx) => (
                <div
                  key={idx}
                  className="relative rounded-lg border border-slate-200 overflow-hidden bg-slate-50 p-1 flex items-center gap-2"
                >
                  {att.mimeType.startsWith('image/') ? (
                    <img
                      src={att.dataUrl}
                      alt={att.fileName}
                      className="w-12 h-12 rounded object-cover"
                    />
                  ) : (
                    <span className="text-[10px] font-mono px-2">PDF</span>
                  )}
                  <span className="text-xs text-slate-700 max-w-[120px] truncate pr-5">
                    {att.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 text-slate-500 hover:text-[#DC2626] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-5 py-2.5 text-sm font-semibold text-slate-700 hover:text-[#12265E] cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer disabled:opacity-60"
          >
            {submitting ? t.form.submitting : t.form.submitNormal}
          </button>
        </div>
      </form>
    </div>
  );
}
