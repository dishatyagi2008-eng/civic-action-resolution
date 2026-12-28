import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  MessageSquare,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  STATUS_STEPS,
  type ComplaintImage,
  type ComplaintMessage,
  type ComplaintSummary,
  type Department,
  type LanguageCode,
  type StatusHistoryItem,
  type UserProfile,
} from '../types/car.ts';
import { apiFetch } from '../lib/firebase.ts';
import { useT } from '../lib/i18n.ts';
import { CivicMap } from './CivicMap.tsx';
import {
  deptDisplayName,
  deptNameByIdOrCode,
  formatDateTime,
  formatRelativeDate,
  priorityColorClass,
  StatusText,
} from './StatusMeta.tsx';

export function ComplaintDetail({
  complaintId,
  user,
  lang,
  departments,
  onBack,
  onChanged,
}: {
  complaintId: number;
  user: UserProfile;
  lang: LanguageCode;
  departments: Department[];
  onBack: () => void;
  onChanged: () => void;
}) {
  const t = useT(lang);
  const isStaff = user.role === 'officer' || user.role === 'commissioner';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [complaint, setComplaint] = useState<ComplaintSummary | null>(null);
  const [images, setImages] = useState<ComplaintImage[]>([]);
  const [history, setHistory] = useState<StatusHistoryItem[]>([]);
  const [messages, setMessages] = useState<ComplaintMessage[]>([]);
  const [aiLogs, setAiLogs] = useState<
    Array<{ id: number; agentType: string; resultJson: string; createdAt: string }>
  >([]);
  const [staffList, setStaffList] = useState<
    Array<{ id: number; fullName: string; role: string; departmentName: string | null }>
  >([]);

  // Communication form
  const [msgBody, setMsgBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [msgFile, setMsgFile] = useState<{ dataUrl: string; fileName: string } | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [draftType, setDraftType] = useState<
    'acknowledgement' | 'progress' | 'delay' | 'resolved' | 'clarification'
  >('acknowledgement');

  // Staff update controls
  const [newStatus, setNewStatus] = useState('Submitted');
  const [newDeptId, setNewDeptId] = useState<string>('');
  const [newOfficerId, setNewOfficerId] = useState<string>('');
  const [assignedTeam, setAssignedTeam] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch(`/api/complaints/${complaintId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.detail.notFound);
      setComplaint(data.complaint);
      setImages(data.images ?? []);
      setHistory(data.history ?? []);
      setMessages(data.messages ?? []);
      setAiLogs(data.aiLogs ?? []);

      setNewStatus(data.complaint.status);
      setNewDeptId(data.complaint.departmentId ? String(data.complaint.departmentId) : '');
      setNewOfficerId(
        data.complaint.assignedOfficerId ? String(data.complaint.assignedOfficerId) : '',
      );
      setAssignedTeam(data.complaint.assignedTeam || '');
      setExpectedDate(
        data.complaint.expectedResolutionAt
          ? new Date(data.complaint.expectedResolutionAt).toISOString().slice(0, 10)
          : '',
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.detail.notFound);
    } finally {
      setLoading(false);
    }
  }, [complaintId, t.detail.notFound]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!isStaff) return;
    apiFetch('/api/staff/officers')
      .then((r) => r.json())
      .then((d) => setStaffList(d.staff ?? []))
      .catch(() => {});
  }, [isStaff]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim()) return;
    setSendingMsg(true);
    setError('');
    try {
      const res = await apiFetch(`/api/complaints/${complaintId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          body: msgBody.trim(),
          isInternalNote: isStaff ? isInternalNote : false,
          attachmentDataUrl: msgFile?.dataUrl,
          attachmentName: msgFile?.fileName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send message.');
      setMessages((prev) => [...prev, data.message]);
      setMsgBody('');
      setMsgFile(null);
      setNotice(isInternalNote ? t.detail.msgSentInternal : t.detail.msgSentPublic);
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAiDraft = async () => {
    setDrafting(true);
    setError('');
    try {
      const res = await apiFetch('/api/ai/draft-message', {
        method: 'POST',
        body: JSON.stringify({
          complaintId,
          messageType: draftType,
          language: lang,
          officerNotes: statusNote || assignedTeam || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not draft message.');
      setMsgBody(data.draft.messageBody);
      setIsInternalNote(false);
      setNotice(t.detail.aiDraftInserted);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setDrafting(false);
    }
  };

  const handleStaffUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUpdate(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch(`/api/complaints/${complaintId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          departmentId: newDeptId ? Number(newDeptId) : null,
          assignedOfficerId: newOfficerId ? Number(newOfficerId) : null,
          assignedTeam,
          expectedResolutionAt: expectedDate ? new Date(expectedDate).toISOString() : null,
          note: statusNote || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed.');
      setStatusNote('');
      setNotice(t.detail.complaintUpdated);
      await loadDetail();
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleEscalate = async () => {
    setSavingUpdate(true);
    try {
      const res = await apiFetch(`/api/complaints/${complaintId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          escalate: true,
          priority: 'high',
          note: t.detail.caseEscalated,
        }),
      });
      if (!res.ok) throw new Error('Escalation failed.');
      setNotice(t.detail.caseEscalated);
      await loadDetail();
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.common.noData);
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleUploadProof = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'evidence' | 'completion',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.8 * 1024 * 1024) {
      setError(t.detail.imgSizeErr);
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiFetch(`/api/complaints/${complaintId}/images`, {
          method: 'POST',
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || 'image/jpeg',
            dataUrl: String(reader.result ?? ''),
            kind,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed.');
        setImages((prev) => [...prev, data.image]);
        setNotice(kind === 'completion' ? t.detail.proofUploaded : t.detail.evidenceUploaded);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t.common.noData);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (loading) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">{t.common.loading}</div>
    );
  }

  if (!complaint) {
    return (
      <div className="p-8 rounded-xl border border-slate-200 bg-white">
        <p className="text-sm text-[#DC2626]">{error || t.detail.notFound}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 text-xs font-semibold text-[#12265E] underline cursor-pointer"
        >
          ← {t.common.back}
        </button>
      </div>
    );
  }

  const currentStageIdx = STATUS_STEPS.indexOf(
    complaint.status as (typeof STATUS_STEPS)[number],
  );

  const priorityLabel = t.priorities[complaint.priority] ?? complaint.priority;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#12265E] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.common.back}
        </button>
        <span className="font-mono text-xs text-slate-500">{complaint.ticketId}</span>
      </div>

      {complaint.isEmergency && (
        <div className="p-4 rounded-xl bg-[#DC2626] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              {t.detail.emergencyBanner} · {complaint.ticketId}
            </span>
          </div>
          <span className="text-xs text-white/90">{t.detail.call112}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-[#DC2626]/5 border border-[#DC2626]/25 text-xs text-[#DC2626]">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-[#047857]/5 border border-[#047857]/25 text-xs text-[#047857]">
          {notice}
        </div>
      )}

      {/* Main Header Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mb-2">
          <span className="font-mono font-medium text-[#12265E]">{complaint.ticketId}</span>
          <span aria-hidden="true">·</span>
          <span>{t.categories[complaint.category] ?? complaint.category}</span>
          <span aria-hidden="true">·</span>
          <span className={priorityColorClass(complaint.priority, complaint.isEmergency)}>
            {priorityLabel} {t.detail.prioritySuffix}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t.detail.submittedAt} {formatDateTime(complaint.createdAt, lang)}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <h1 className="font-display text-2xl font-bold text-[#12265E]">
            {complaint.title}
          </h1>
          <span className="text-sm shrink-0">
            <StatusText status={complaint.status} isEmergency={complaint.isEmergency} lang={lang} />
          </span>
        </div>

        <p className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
          {complaint.description}
        </p>

        <div className="mt-5 pt-5 border-t border-slate-200 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-slate-500">{t.detail.location}</p>
            <p className="font-medium text-[#12265E] mt-0.5">
              {complaint.areaColony}, {complaint.city}
              {complaint.landmark ? ` (${complaint.landmark})` : ''}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{t.detail.department}</p>
            <p className="font-medium text-[#12265E] mt-0.5">
              {deptNameByIdOrCode(
                departments,
                complaint.departmentId,
                complaint.departmentCode,
                lang,
                complaint.departmentName ?? t.detail.generalCell,
              )}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{t.detail.assignedTeamOfficer}</p>
            <p className="font-medium text-[#12265E] mt-0.5">
              {complaint.assignedTeam ||
                complaint.assignedOfficer?.fullName ||
                t.detail.pendingAssign}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{t.detail.expectedResolution}</p>
            <p className="font-mono font-medium text-[#1D4ED8] mt-0.5 tabular-nums">
              {formatRelativeDate(complaint.expectedResolutionAt, lang)}
            </p>
          </div>
        </div>
      </div>

      {/* Visual 9-Stage Tracking Timeline */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-bold text-[#12265E] mb-4">{t.detail.timelineTitle}</h2>
        <div className="overflow-x-auto pb-2">
          <div className="flex items-start gap-2 min-w-[680px]">
            {STATUS_STEPS.slice(0, 8).map((step, idx) => {
              const reached =
                currentStageIdx >= idx ||
                (complaint.status === 'Closed' && idx <= 7) ||
                (complaint.status === 'Resolved' && idx <= 6);
              return (
                <div key={step} className="flex-1 flex flex-col items-center text-center">
                  <div className="w-full flex items-center">
                    <div
                      className={`flex-1 h-0.5 ${idx === 0 ? 'opacity-0' : reached ? 'bg-[#1D4ED8]' : 'bg-slate-200'}`}
                    />
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono shrink-0 ${
                        reached
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 border border-slate-300 text-slate-500'
                      }`}
                    >
                      {reached ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                    </div>
                    <div
                      className={`flex-1 h-0.5 ${idx === 7 ? 'opacity-0' : reached && currentStageIdx > idx ? 'bg-[#1D4ED8]' : 'bg-slate-200'}`}
                    />
                  </div>
                  <p
                    className={`mt-2 text-[11px] leading-tight ${reached ? 'text-[#12265E] font-semibold' : 'text-slate-400'}`}
                  >
                    {t.statuses[step] ?? step}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {history.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
            {history.map((h) => (
              <div key={h.id} className="flex flex-wrap justify-between gap-2 text-xs">
                <span className="text-slate-700">
                  <strong className="text-[#12265E]">
                    {t.statuses[h.toStatus] ?? h.toStatus}
                  </strong>
                  {h.note ? ` — ${h.note}` : ''}
                  {h.changedByName ? ` (${h.changedByName})` : ''}
                </span>
                <span className="font-mono text-slate-400">
                  {formatDateTime(h.createdAt, lang)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Column: Citizen–Officer Communication */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#12265E] flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#1D4ED8]" />
                {t.detail.threadTitle}
              </h2>
              <span className="text-[11px] text-slate-500 font-mono">
                {messages.length} {t.detail.entries}
              </span>
            </div>

            <div className="p-5 space-y-4 max-h-[420px] overflow-y-auto">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">{t.detail.noMessages}</p>
              ) : (
                messages.map((m) => {
                  const isMine = m.senderId === user.id;
                  return (
                    <div
                      key={m.id}
                      className={`p-4 rounded-xl border text-sm ${
                        m.isInternalNote
                          ? 'bg-amber-50 border-amber-200'
                          : m.senderRole === 'officer' || m.senderRole === 'commissioner'
                            ? 'bg-[#1D4ED8]/5 border-[#1D4ED8]/25'
                            : isMine
                              ? 'bg-[#12265E]/5 border-slate-200'
                              : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 mb-1.5">
                        <span className="font-semibold text-[#12265E] flex items-center gap-1.5">
                          {m.isInternalNote && <Lock className="w-3 h-3 text-amber-700" />}
                          {m.senderName ?? t.detail.generalCell} ·{' '}
                          {t.roles[m.senderRole] ?? m.senderRole}
                          {m.isInternalNote ? ` (${t.detail.internalNoteLabel})` : ''}
                        </span>
                        <span className="font-mono">{formatDateTime(m.createdAt, lang)}</span>
                      </div>
                      <p className="text-slate-800 whitespace-pre-wrap leading-relaxed text-[13px]">
                        {m.body}
                      </p>
                      {m.attachmentDataUrl && (
                        <div className="mt-2.5">
                          <img
                            src={m.attachmentDataUrl}
                            alt={m.attachmentName || t.detail.attachPhoto}
                            className="max-h-40 rounded-lg border border-slate-200"
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSendMessage}
              className="p-5 border-t border-slate-200 bg-slate-50 space-y-3"
            >
              {isStaff && (
                <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-200">
                  <select
                    value={draftType}
                    onChange={(e) =>
                      setDraftType(
                        e.target.value as
                          | 'acknowledgement'
                          | 'progress'
                          | 'delay'
                          | 'resolved'
                          | 'clarification',
                      )
                    }
                    className="text-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  >
                    <option value="acknowledgement">{t.detail.draftAck}</option>
                    <option value="progress">{t.detail.draftProg}</option>
                    <option value="delay">{t.detail.draftDelay}</option>
                    <option value="clarification">{t.detail.draftClar}</option>
                    <option value="resolved">{t.detail.draftRes}</option>
                  </select>
                  <button
                    type="button"
                    disabled={drafting}
                    onClick={handleAiDraft}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {drafting ? t.detail.drafting : t.detail.draftBtn}
                  </button>
                  <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                    />
                    {t.detail.internalCheckbox}
                  </label>
                </div>
              )}

              <textarea
                rows={3}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder={
                  isStaff
                    ? isInternalNote
                      ? t.detail.phInternal
                      : t.detail.phOfficer
                    : t.detail.phCitizen
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1D4ED8]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-[#12265E] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{msgFile ? msgFile.fileName : t.detail.attachPhoto}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f || f.size > 1.8 * 1024 * 1024) return;
                      const reader = new FileReader();
                      reader.onload = () =>
                        setMsgFile({
                          fileName: f.name,
                          dataUrl: String(reader.result ?? ''),
                        });
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>

                <button
                  type="submit"
                  disabled={sendingMsg || !msgBody.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendingMsg ? t.detail.sending : t.common.sendMessage}
                </button>
              </div>
            </form>
          </div>

          {/* Evidence & Completion Proof Gallery */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#12265E]">
                {t.detail.evidenceTitle} ({images.length})
              </h2>
              <div className="flex gap-2">
                <label className="px-3 py-1.5 text-xs font-semibold text-[#12265E] bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                  {t.detail.addEvidence}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => handleUploadProof(e, 'evidence')}
                  />
                </label>
                {isStaff && (
                  <label className="px-3 py-1.5 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065F46] rounded-lg cursor-pointer">
                    {t.detail.completionProof}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => handleUploadProof(e, 'completion')}
                    />
                  </label>
                )}
              </div>
            </div>
            {images.length === 0 ? (
              <p className="text-xs text-slate-500">{t.detail.noAttachments}</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {images.map((img) => (
                  <figure
                    key={img.id}
                    className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.fileName}
                      className="w-full h-32 object-cover"
                    />
                    <figcaption className="px-2 py-1.5 text-[11px] text-slate-600 truncate">
                      {img.kind === 'completion' ? `${t.detail.completionTag} · ` : ''}
                      {img.fileName}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Map + Staff Controls + AI Triage Logs */}
        <div className="lg:col-span-5 space-y-6">
          {isStaff && (
            <form
              onSubmit={handleStaffUpdate}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#12265E]">{t.detail.staffActionsTitle}</h2>
                {user.role === 'commissioner' && (
                  <button
                    type="button"
                    onClick={handleEscalate}
                    className="text-xs font-semibold text-[#DC2626] underline cursor-pointer"
                  >
                    {t.detail.escalateCase}
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.detail.updateStatus}
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {STATUS_STEPS.map((s) => (
                    <option key={s} value={s}>
                      {t.statuses[s] ?? s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.detail.department}
                </label>
                <select
                  value={newDeptId}
                  onChange={(e) => setNewDeptId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">{t.detail.unassigned}</option>
                  {departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {deptDisplayName(d, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.detail.assignOfficer}
                </label>
                <select
                  value={newOfficerId}
                  onChange={(e) => setNewOfficerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">{t.detail.unassigned}</option>
                  {staffList.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.fullName} ({t.roles[s.role] ?? s.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.detail.fieldTeamName}
                </label>
                <input
                  value={assignedTeam}
                  onChange={(e) => setAssignedTeam(e.target.value)}
                  placeholder={t.detail.fieldTeamPh}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.detail.estimatedDate}
                </label>
                <input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.detail.statusNoteLabel}
                </label>
                <input
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder={t.detail.statusNotePh}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingUpdate}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {savingUpdate ? t.detail.saving : t.detail.saveNotifyBtn}
              </button>
            </form>
          )}

          {complaint.latitude != null && complaint.longitude != null && (
            <div className="space-y-2">
              <h2 className="text-xs font-bold text-[#12265E]">{t.detail.pinnedLocation}</h2>
              <CivicMap
                lang={lang}
                markers={[
                  {
                    id: complaint.id,
                    ticketId: complaint.ticketId,
                    title: complaint.title,
                    category: complaint.category,
                    areaColony: complaint.areaColony,
                    city: complaint.city,
                    status: complaint.status,
                    isEmergency: complaint.isEmergency,
                    lat: complaint.latitude,
                    lng: complaint.longitude,
                  },
                ]}
                center={{ lat: complaint.latitude, lng: complaint.longitude }}
                zoom={14}
                heightClass="h-[260px]"
              />
            </div>
          )}

          {isStaff && aiLogs.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-xs font-bold text-[#12265E] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8]" />
                {t.detail.aiLogTitle}
              </h2>
              {aiLogs.slice(0, 4).map((l) => (
                <div key={l.id} className="text-[11px] border-t border-slate-100 pt-2">
                  <p className="font-semibold text-[#1D4ED8] capitalize">
                    {l.agentType.replace('_', ' ')} {t.detail.agentSuffix}
                  </p>
                  <p className="text-slate-600 font-mono truncate">{l.resultJson}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
