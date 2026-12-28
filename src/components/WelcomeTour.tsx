import { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Camera,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Shield,
  Users,
} from 'lucide-react';
import type { LanguageCode, UserProfile } from '../types/car.ts';
import { useT } from '../lib/i18n.ts';

const STEP_ICONS = [Shield, Camera, MapPin, MessageSquare, AlertTriangle, BarChart3];

export function WelcomeTour({
  user,
  lang,
  onComplete,
}: {
  user: UserProfile;
  lang: LanguageCode;
  onComplete: () => void;
}) {
  const t = useT(lang);
  const [stepIdx, setStepIdx] = useState(-1);

  if (stepIdx === -1) {
    return (
      <div className="min-h-screen bg-[#F2F6FC] flex items-center justify-center p-4">
        <div className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center">
          <div className="w-14 h-14 mx-auto rounded-xl bg-[#12265E] text-[#FBBF24] flex items-center justify-center mb-5">
            <Users className="w-7 h-7" />
          </div>
          <p className="text-xs font-semibold text-[#1D4ED8] mb-2">
            {t.tour.signedInAs}: {user.fullName} · {t.roles[user.role] ?? user.role}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#12265E]">
            {t.tour.welcomeHeading}
          </h1>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            {t.tagline} {t.tour.welcomeSub}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setStepIdx(0)}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
            >
              {t.tour.startBtn}
            </button>
            <button
              type="button"
              onClick={onComplete}
              className="px-6 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg cursor-pointer"
            >
              {t.common.skip}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const current = t.tour.steps[stepIdx];
  const Icon = STEP_ICONS[stepIdx] ?? Shield;
  const isLast = stepIdx === t.tour.steps.length - 1;

  return (
    <div className="min-h-screen bg-[#F2F6FC] flex items-center justify-center p-4">
      <div className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center justify-between mb-6 text-xs text-slate-500">
          <span className="font-mono font-medium text-[#1D4ED8]">
            {t.tour.stepLabel} {stepIdx + 1} / {t.tour.steps.length}
          </span>
          <button
            type="button"
            onClick={onComplete}
            className="hover:text-[#12265E] underline cursor-pointer"
          >
            {t.common.skip}
          </button>
        </div>

        <div className="flex gap-1.5 mb-7">
          {t.tour.steps.map((_, idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx <= stepIdx ? 'bg-[#1D4ED8]' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        <div className="w-12 h-12 rounded-xl bg-[#12265E]/5 text-[#12265E] flex items-center justify-center mb-4">
          <Icon className="w-6 h-6" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#12265E]">{current.title}</h2>
        <p className="mt-3 text-sm text-slate-600 leading-relaxed">{current.body}</p>

        <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg disabled:opacity-40 cursor-pointer"
          >
            {t.common.previous}
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065F46] rounded-lg cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t.common.finish}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIdx((i) => i + 1)}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
            >
              {t.common.next}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
