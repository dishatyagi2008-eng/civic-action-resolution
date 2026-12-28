import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Phone,
  Shield,
  Users,
} from 'lucide-react';
import type { AppRoute, LanguageCode, PublicOverview, UserProfile } from '../types/car.ts';
import { useT } from '../lib/i18n.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { CivicWatermarks } from './CivicWatermarks.tsx';
import { LanguageSwitcher } from './StatusMeta.tsx';
import type { AuthPortal } from './AuthPages.tsx';

const HERO_IMG = '/src/assets/images/hero_civic_action_1798450954359.jpg';
const WATER_IMG = '/src/assets/images/service_water_pipeline_1798450954844.jpg';
const ROAD_IMG = '/src/assets/images/service_road_maintenance_1798450954449.jpg';
const LIGHT_IMG = '/src/assets/images/service_sanitation_lighting_1798450955614.jpg';
const FIRE_IMG = '/src/assets/images/service_fire_safety_1798450954718.jpg';

const STEP_ICONS = [MapPin, Shield, MessageSquare, CheckCircle2];

interface LandingPageProps {
  lang: LanguageCode;
  onChangeLang: (l: LanguageCode) => void;
  overview: PublicOverview | null;
  user: UserProfile | null;
  onNavigate: (route: AppRoute) => void;
  onOpenAuthPortal?: (mode: 'login' | 'signup', portal: AuthPortal) => void;
  onGuestExplore: () => void;
}

export function LandingPage({
  lang,
  onChangeLang,
  overview,
  user,
  onNavigate,
  onOpenAuthPortal,
  onGuestExplore,
}: LandingPageProps) {
  const t = useT(lang);
  const [contactSent, setContactSent] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', email: '', message: '' });

  const stats = overview?.stats ?? {
    totalComplaints: 0,
    resolvedComplaints: 0,
    activeComplaints: 0,
    emergencyComplaints: 0,
    departmentsCount: 10,
    areasCount: 12,
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim()) return;
    setContactSent(true);
    setContactForm({ name: '', email: '', message: '' });
  };

  return (
    <div className="min-h-screen bg-[#F2F6FC] text-[#12265E] flex flex-col">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-md cursor-pointer"
          >
            <BrandLogo variant="dark" />
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#home" className="hover:text-[#12265E] transition-colors whitespace-nowrap shrink-0">
              {t.nav.home}
            </a>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="hover:text-[#12265E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.about}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('how-it-works')}
              className="hover:text-[#12265E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.howItWorks}
            </button>
            <a href="#services" className="hover:text-[#12265E] transition-colors whitespace-nowrap shrink-0">
              {t.nav.services}
            </a>
            <a href="#contact" className="hover:text-[#12265E] transition-colors whitespace-nowrap shrink-0">
              {t.nav.contact}
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageSwitcher lang={lang} onChange={onChangeLang} />
            {user ? (
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    user.role === 'commissioner'
                      ? 'commissioner-dashboard'
                      : user.role === 'officer'
                        ? 'officer-dashboard'
                        : 'dashboard',
                  )
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.nav.dashboard}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="hidden sm:inline-flex px-3.5 py-2 text-xs font-semibold text-[#12265E] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.nav.signIn}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('signup')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.nav.getStarted}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="bg-gradient-to-r from-[#12265E] via-[#1E3A8A] to-[#047857] text-white/95 text-xs py-2.5 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
          <Phone className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
          <span>{t.hero.emergencyNote}</span>
          <span aria-hidden="true" className="text-white/35">·</span>
          <span className="text-white/85">{t.tagline}</span>
        </div>
      </div>

      <section
        id="home"
        className="relative overflow-hidden bg-gradient-to-br from-[#EEF4FF] via-white to-[#ECFDF5] border-b border-slate-200/80"
      >
        <CivicWatermarks className="absolute inset-0" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-[#1D4ED8] tracking-wide mb-3">
                C.A.R. · {t.brandFull} · {t.hero.eyebrow}
              </p>
              <h1 className="font-display text-[clamp(2.2rem,4vw,3.6rem)] font-bold leading-[1.08] tracking-tight text-[#12265E]">
                {t.hero.title}
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                {t.hero.subtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate(user ? 'report' : 'signup')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg shadow-md shadow-[#1D4ED8]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.hero.reportBtn}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onGuestExplore}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#12265E] bg-white border border-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.hero.exploreBtn}
                </button>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <span>{t.hero.metaDepartments}</span>
                <span aria-hidden="true">·</span>
                <span>{t.hero.metaLanguages}</span>
                <span aria-hidden="true">·</span>
                <span>{t.hero.metaThread}</span>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full rounded-xl overflow-hidden border border-slate-200 bg-[#12265E] min-h-[300px] lg:min-h-[380px]">
                <img
                  src={HERO_IMG}
                  alt={t.landing.altHero}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#08122E]/75 via-[#08122E]/15 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4 text-white">
                  <div>
                    <p className="text-xs text-white/80 font-medium">{t.hero.overlayEyebrow}</p>
                    <p className="text-sm sm:text-base font-semibold mt-0.5">{t.hero.overlayTopics}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
            <div className="p-6">
              <p className="text-xs font-medium text-slate-500">{t.stats.total}</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#12265E]">
                {stats.totalComplaints}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t.hero.statLiveDb}</p>
            </div>
            <div className="p-6">
              <p className="text-xs font-medium text-slate-500">{t.stats.resolved}</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#047857]">
                {stats.resolvedComplaints}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t.hero.statVerified}</p>
            </div>
            <div className="p-6">
              <p className="text-xs font-medium text-slate-500">{t.stats.active}</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#1D4ED8]">
                {stats.activeComplaints}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t.hero.statFieldTeams}</p>
            </div>
            <div className="p-6">
              <p className="text-xs font-medium text-[#DC2626]">{t.stats.emergency}</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#DC2626]">
                {stats.emergencyComplaints}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t.hero.statPriorityQueue}</p>
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold text-[#1D4ED8] mb-2">{t.landing.servicesEyebrow}</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#12265E]">
            {t.landing.servicesTitle}
          </h2>
          <p className="mt-3 text-slate-600">{t.landing.servicesSubtitle}</p>
        </div>

        <div className="grid md:grid-cols-12 gap-6">
          <article className="md:col-span-7 group rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="h-60 overflow-hidden bg-slate-100">
              <img
                src={WATER_IMG}
                alt={t.landing.altWater}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-500">{t.landing.bentoWaterMeta}</p>
              <h3 className="mt-1.5 text-xl font-semibold text-[#12265E]">
                {t.landing.bentoWaterTitle}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {t.landing.bentoWaterDesc}
              </p>
            </div>
          </article>

          <article className="md:col-span-5 group rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="h-60 overflow-hidden bg-slate-100">
              <img
                src={FIRE_IMG}
                alt={t.landing.altFire}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </div>
            <div className="p-6">
              <p className="text-xs text-[#DC2626] font-medium">{t.landing.bentoFireMeta}</p>
              <h3 className="mt-1.5 text-xl font-semibold text-[#12265E]">
                {t.landing.bentoFireTitle}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {t.landing.bentoFireDesc}
              </p>
            </div>
          </article>

          <article className="md:col-span-5 group rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="h-56 overflow-hidden bg-slate-100">
              <img
                src={ROAD_IMG}
                alt={t.landing.altRoad}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-500">{t.landing.bentoRoadMeta}</p>
              <h3 className="mt-1.5 text-xl font-semibold text-[#12265E]">
                {t.landing.bentoRoadTitle}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {t.landing.bentoRoadDesc}
              </p>
            </div>
          </article>

          <article className="md:col-span-7 group rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="h-56 overflow-hidden bg-slate-100">
              <img
                src={LIGHT_IMG}
                alt={t.landing.altLight}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-500">{t.landing.bentoLightMeta}</p>
              <h3 className="mt-1.5 text-xl font-semibold text-[#12265E]">
                {t.landing.bentoLightTitle}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {t.landing.bentoLightDesc}
              </p>
            </div>
          </article>
        </div>
      </section>

      <section className="bg-white border-y border-slate-200/80 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-[#1D4ED8] mb-2">{t.landing.workflowEyebrow}</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#12265E]">
              {t.landing.workflowTitle}
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {t.landing.workflowSteps.map((step, i) => {
              const Icon = STEP_ICONS[i] ?? CheckCircle2;
              return (
                <div key={step.num} className="p-6 rounded-xl border border-slate-200 bg-[#F2F6FC]">
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-mono text-xs font-semibold text-[#1D4ED8]">{step.num}</span>
                    <Icon className="w-5 h-5 text-[#12265E]" />
                  </div>
                  <h3 className="text-base font-semibold text-[#12265E]">{step.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold text-[#1D4ED8] mb-2">{t.landing.collabEyebrow}</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#12265E]">
              {t.landing.collabTitle}
            </h2>
            <p className="mt-4 text-slate-600 leading-relaxed">{t.landing.collabSubtitle}</p>

            <div className="mt-6 space-y-4">
              <div className="flex items-start gap-3 pb-4 border-b border-slate-200">
                <Users className="w-5 h-5 text-[#1D4ED8] mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-sm font-semibold text-[#12265E]">{t.landing.portalCitizenTitle}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">{t.landing.portalCitizenDesc}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 pb-4 border-b border-slate-200">
                <AlertTriangle className="w-5 h-5 text-[#DC2626] mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-sm font-semibold text-[#12265E]">{t.landing.portalOfficerTitle}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">{t.landing.portalOfficerDesc}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Shield className="w-5 h-5 text-[#12265E] mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-sm font-semibold text-[#12265E]">{t.landing.portalCommTitle}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">{t.landing.portalCommDesc}</p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onOpenAuthPortal
                      ? onOpenAuthPortal('login', 'citizen')
                      : onNavigate('login')
                  }
                  className="px-4 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t.auth.portalCitizenBtn}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenAuthPortal
                      ? onOpenAuthPortal('login', 'officer')
                      : onNavigate('login')
                  }
                  className="px-4 py-2.5 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065F46] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t.auth.portalOfficerBtn}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenAuthPortal
                      ? onOpenAuthPortal('login', 'commissioner')
                      : onNavigate('login')
                  }
                  className="px-4 py-2.5 text-xs font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t.auth.portalCommBtn}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-200/40 bg-gradient-to-br from-[#12265E] via-[#172F73] to-[#065F46] text-white p-8 shadow-lg shadow-[#12265E]/15">
            <p className="text-xs font-semibold text-[#FBBF24] mb-2">{t.landing.agentsEyebrow}</p>
            <h3 className="font-display text-2xl font-bold">{t.landing.agentsTitle}</h3>
            <ul className="mt-6 space-y-3 text-sm text-white/90">
              {t.landing.agentsList.map((line, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#FBBF24] mt-0.5">0{i + 1}</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('chatbot')}
                className="px-5 py-2.5 text-xs font-semibold text-[#12265E] bg-white hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                {t.landing.askAssistantBtn}
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenAuthPortal
                    ? onOpenAuthPortal('signup', 'citizen')
                    : onNavigate('signup')
                }
                className="px-5 py-2.5 text-xs font-semibold text-[#12265E] bg-[#FBBF24] hover:bg-[#F59E0B] rounded-lg transition-colors cursor-pointer"
              >
                {t.landing.createCitizenBtn}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section id="contact" className="bg-white border-t border-slate-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold text-[#1D4ED8] mb-2">{t.landing.contactEyebrow}</p>
            <h2 className="font-display text-3xl font-bold text-[#12265E]">
              {t.landing.contactTitle}
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">{t.landing.contactSubtitle}</p>
            <div className="mt-6 space-y-2 text-sm text-slate-700">
              <p>
                <span className="font-semibold">{t.landing.contactEmergencyLabel}</span>{' '}
                {t.landing.contactEmergencyVal}
              </p>
              <p>
                <span className="font-semibold">{t.landing.contactEmailLabel}</span>{' '}
                helpdesk@car-municipal.gov.in
              </p>
              <p>
                <span className="font-semibold">{t.landing.contactLanguagesLabel}</span>{' '}
                {t.hero.metaLanguages}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            {contactSent ? (
              <div className="p-6 rounded-xl border border-[#047857]/30 bg-[#047857]/5">
                <p className="text-base font-semibold text-[#047857]">{t.landing.contactSentTitle}</p>
                <p className="text-sm text-slate-600 mt-1">{t.landing.contactSentDesc}</p>
                <button
                  type="button"
                  onClick={() => setContactSent(false)}
                  className="mt-4 text-xs font-semibold text-[#12265E] underline cursor-pointer"
                >
                  {t.landing.contactAnotherBtn}
                </button>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <input
                    required
                    value={contactForm.name}
                    onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    placeholder={t.landing.contactNamePh}
                    className="w-full rounded-lg border border-slate-300 bg-[#F2F6FC] px-4 py-2.5 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <input
                    required
                    type="email"
                    value={contactForm.email}
                    onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    placeholder={t.landing.contactEmailPh}
                    className="w-full rounded-lg border border-slate-300 bg-[#F2F6FC] px-4 py-2.5 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
                <textarea
                  required
                  rows={4}
                  value={contactForm.message}
                  onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                  placeholder={t.landing.contactMsgPh}
                  className="w-full rounded-lg border border-slate-300 bg-[#F2F6FC] px-4 py-2.5 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
                <button
                  type="submit"
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg transition-colors cursor-pointer"
                >
                  {t.landing.contactSendBtn}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      <footer className="bg-[#08122E] text-white/80 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <BrandLogo variant="light" />
            <p className="mt-2 text-xs text-white/65 max-w-md">{t.tagline}</p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-white/75">
            <button type="button" onClick={() => onNavigate('about')} className="hover:text-white cursor-pointer">
              {t.nav.about}
            </button>
            <button type="button" onClick={() => onNavigate('how-it-works')} className="hover:text-white cursor-pointer">
              {t.nav.howItWorks}
            </button>
            <button type="button" onClick={() => onNavigate('help')} className="hover:text-white cursor-pointer">
              {t.common.help}
            </button>
            <button type="button" onClick={() => onNavigate('login')} className="hover:text-white cursor-pointer">
              {t.nav.signIn}
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6 pt-6 border-t border-white/10 text-xs text-white/50 flex flex-wrap justify-between gap-2">
          <span>© {new Date().getFullYear()} {t.landing.footerCopyright}</span>
          <span>{t.landing.footerDisclaimer}</span>
        </div>
      </footer>
    </div>
  );
}
