import { AlertTriangle, CheckCircle2, Clock, Phone, ShieldCheck } from 'lucide-react';
import type { AppRoute, Department, LanguageCode } from '../types/car.ts';
import { STATUS_STEPS } from '../types/car.ts';
import { useT } from '../lib/i18n.ts';
import { deptDisplayName } from './StatusMeta.tsx';

export function InfoPages({
  mode,
  lang,
  departments,
  onNavigate,
}: {
  mode: 'about' | 'how-it-works' | 'help';
  lang: LanguageCode;
  departments: Department[];
  onNavigate: (r: AppRoute) => void;
}) {
  const t = useT(lang);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="border-b border-slate-200 pb-6">
        <p className="text-xs font-semibold text-[#1D4ED8] mb-2">
          C.A.R. · {t.brandFull}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#12265E]">
          {mode === 'about'
            ? t.info.aboutTitle
            : mode === 'how-it-works'
              ? t.info.howTitle
              : t.info.helpTitle}
        </h1>
        <p className="mt-3 text-slate-600 max-w-2xl leading-relaxed">{t.tagline}</p>
      </div>

      <div className="p-5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/5 flex items-start gap-3">
        <Phone className="w-5 h-5 text-[#DC2626] mt-0.5 shrink-0" />
        <div className="text-sm">
          <p className="font-semibold text-[#DC2626]">{t.info.advisoryTitle}</p>
          <p className="text-slate-700 mt-1">{t.common.emergencyBanner}</p>
        </div>
      </div>

      {mode === 'about' && (
        <div className="space-y-8">
          <section className="grid sm:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <ShieldCheck className="w-6 h-6 text-[#1D4ED8] mb-3" />
              <h2 className="text-lg font-semibold text-[#12265E]">{t.info.missionTitle}</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{t.info.missionDesc}</p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <CheckCircle2 className="w-6 h-6 text-[#047857] mb-3" />
              <h2 className="text-lg font-semibold text-[#12265E]">{t.info.humanAiTitle}</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{t.info.humanAiDesc}</p>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[#12265E] mb-4">{t.info.deptTableTitle}</h2>
            <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-semibold">{t.info.colCode}</th>
                    <th className="py-3 px-4 font-semibold">{t.info.colDept}</th>
                    <th className="py-3 px-4 font-semibold text-right">{t.info.colSla}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departments.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono text-xs text-[#1D4ED8] font-medium">
                        {d.code}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#12265E]">
                        {deptDisplayName(d, lang)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-slate-700">
                        {d.slaHours} {t.info.hrs}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {mode === 'how-it-works' && (
        <div className="space-y-8">
          <div className="border border-slate-200 rounded-xl bg-white p-6">
            <h2 className="text-xl font-semibold text-[#12265E] mb-4">{t.info.lifecycleTitle}</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              {STATUS_STEPS.map((st, idx) => (
                <div key={st} className="p-4 rounded-lg border border-slate-200 bg-[#F2F6FC]">
                  <p className="font-mono text-xs text-[#1D4ED8] font-semibold">
                    {t.info.stageLabel} {idx + 1}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#12265E]">
                    {t.statuses[st] ?? st}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <Clock className="w-5 h-5 text-[#1D4ED8] mb-2" />
              <h3 className="font-semibold text-[#12265E]">{t.info.slaTitle}</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{t.info.slaDesc}</p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <AlertTriangle className="w-5 h-5 text-[#DC2626] mb-2" />
              <h3 className="font-semibold text-[#12265E]">{t.info.emgTitle}</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{t.info.emgDesc}</p>
            </div>
          </div>
        </div>
      )}

      {mode === 'help' && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-5">
            {t.info.faqs.map((item) => (
              <div key={item.q} className="p-5 rounded-xl border border-slate-200 bg-white">
                <h3 className="text-sm font-semibold text-[#12265E]">{item.q}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('chatbot')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
            >
              {t.info.openAssistantBtn}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="px-5 py-2.5 text-sm font-semibold text-[#12265E] bg-white border border-slate-300 hover:border-[#1D4ED8] rounded-lg cursor-pointer"
            >
              {t.hero.reportBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
