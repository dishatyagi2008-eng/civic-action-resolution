import { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import type { AppNotification, LanguageCode, UserProfile } from '../types/car.ts';
import { apiFetch } from '../lib/firebase.ts';
import { useT } from '../lib/i18n.ts';
import { formatDateTime, LanguageSwitcher } from './StatusMeta.tsx';

export function NotificationsView({
  lang,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onOpenComplaint,
}: {
  lang: LanguageCode;
  notifications: AppNotification[];
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
  onOpenComplaint: (id: number) => void;
}) {
  const t = useT(lang);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#12265E]">
            {t.common.notifications}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{t.notifications.subtitle}</p>
        </div>
        {notifications.some((n) => !n.isRead) && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] bg-white border border-slate-200 rounded-lg cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            {t.notifications.markAllRead}
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="p-10 rounded-xl border border-slate-200 bg-white text-center text-sm text-slate-500">
          <Bell className="w-6 h-6 mx-auto mb-2 text-slate-400" />
          {t.notifications.empty}
        </div>
      ) : (
        <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-100 overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-wrap items-start justify-between gap-3 ${
                n.isRead ? 'bg-white' : 'bg-[#1D4ED8]/[0.04]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm font-semibold ${
                    n.type.includes('emergency') ? 'text-[#DC2626]' : 'text-[#12265E]'
                  }`}
                >
                  {n.title}
                </p>
                <p className="text-xs text-slate-600 mt-1">{n.body}</p>
                <p className="text-[11px] font-mono text-slate-400 mt-1.5">
                  {formatDateTime(n.createdAt, lang)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {n.complaintId && (
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRead(n.id);
                      onOpenComplaint(n.complaintId!);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#12265E] rounded-lg cursor-pointer"
                  >
                    {t.notifications.open}
                  </button>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(n.id)}
                    className="text-xs text-[#1D4ED8] underline cursor-pointer"
                  >
                    {t.notifications.markRead}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileSettingsView({
  mode,
  user,
  lang,
  onChangeLang,
  onUserUpdated,
  onStartTour,
}: {
  mode: 'profile' | 'settings';
  user: UserProfile;
  lang: LanguageCode;
  onChangeLang: (l: LanguageCode) => void;
  onUserUpdated: (u: UserProfile) => void;
  onStartTour: () => void;
}) {
  const t = useT(lang);
  const [form, setForm] = useState({
    fullName: user.fullName,
    mobile: user.mobile,
    address: user.address,
    city: user.city,
    areaColony: user.areaColony,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const res = await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ ...form, language: lang }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        onUserUpdated(data.user);
        setSavedMsg(t.profile.savedMsg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#12265E]">
          {mode === 'profile' ? t.common.profile : t.common.settings}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {t.profile.accountRole}:{' '}
          <strong className="text-[#1D4ED8]">{t.roles[user.role] ?? user.role}</strong> ·{' '}
          {user.email}
        </p>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-lg bg-[#047857]/5 border border-[#047857]/25 text-xs text-[#047857]">
          {savedMsg}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.profile.fullName}
            </label>
            <input
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.profile.mobile}
            </label>
            <input
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {t.profile.address}
          </label>
          <input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.profile.city}
            </label>
            <input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.profile.area}
            </label>
            <input
              value={form.areaColony}
              onChange={(e) => setForm({ ...form, areaColony: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-700">{t.common.language}:</span>
            <LanguageSwitcher lang={lang} onChange={onChangeLang} />
          </div>
          <button
            type="button"
            onClick={onStartTour}
            className="text-xs text-[#1D4ED8] underline cursor-pointer"
          >
            {t.profile.replayTour}
          </button>
        </div>

        <div className="pt-3 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
          >
            {saving ? t.profile.saving : t.common.save}
          </button>
        </div>
      </form>
    </div>
  );
}
