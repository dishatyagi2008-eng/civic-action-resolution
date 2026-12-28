import { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Shield, UserCheck, Users } from 'lucide-react';
import type { AppRoute, LanguageCode, PublicOverview, UserProfile } from '../types/car.ts';
import { apiFetch, setSessionToken, signInWithGoogle } from '../lib/firebase.ts';
import { useT } from '../lib/i18n.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { LanguageSwitcher } from './StatusMeta.tsx';

export type AuthPortal = 'citizen' | 'officer' | 'commissioner';

interface AuthPagesProps {
  mode: 'login' | 'signup' | 'forgot-password';
  initialPortal?: AuthPortal;
  lang: LanguageCode;
  onChangeLang: (l: LanguageCode) => void;
  overview: PublicOverview | null;
  onAuthenticated: (user: UserProfile, isNewLogin: boolean) => void;
  onGuestExplore: () => void;
  onNavigate: (r: AppRoute) => void;
  onRefreshOverview: () => void;
}

export function AuthPages({
  mode,
  initialPortal = 'citizen',
  lang,
  onChangeLang,
  overview,
  onAuthenticated,
  onGuestExplore,
  onNavigate,
  onRefreshOverview,
}: AuthPagesProps) {
  const t = useT(lang);
  const [portal, setPortal] = useState<AuthPortal>(initialPortal);
  const [officerSubMode, setOfficerSubMode] = useState<'login' | 'invite'>(
    mode === 'signup' && initialPortal === 'officer' ? 'invite' : 'login',
  );
  const [commSubMode, setCommSubMode] = useState<'login' | 'setup'>(
    mode === 'signup' && initialPortal === 'commissioner' && overview && !overview.hasCommissioner
      ? 'setup'
      : 'login',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setPortal(initialPortal);
    setError('');
    setNotice('');
    if (initialPortal === 'officer' && mode === 'signup') {
      setOfficerSubMode('invite');
    } else if (initialPortal === 'commissioner' && mode === 'signup' && overview && !overview.hasCommissioner) {
      setCommSubMode('setup');
    }
  }, [initialPortal, mode, overview]);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [reg, setReg] = useState({
    fullName: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
    address: '',
    city: 'New Delhi',
    areaColony: '',
  });

  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [tokenRequested, setTokenRequested] = useState(false);

  const [invite, setInvite] = useState({
    inviteCode: '',
    fullName: '',
    email: '',
    mobile: '',
    password: '',
  });

  const [claim, setClaim] = useState({
    fullName: '',
    email: '',
    password: '',
    city: 'New Delhi',
    claimCode: '',
  });

  const handleSelectPortal = (next: AuthPortal) => {
    setPortal(next);
    setError('');
    setNotice('');
    if (next === 'officer') {
      setOfficerSubMode(mode === 'signup' ? 'invite' : 'login');
    }
    if (next === 'commissioner') {
      setCommSubMode(
        mode === 'signup' && overview && !overview.hasCommissioner ? 'setup' : 'login',
      );
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setBusy(true);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      setSessionToken(null);
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.auth.loginTitle);
      onAuthenticated(data.user, true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.auth.loginTitle);
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.auth.loginTitle);
      if (data.sessionToken) setSessionToken(data.sessionToken);
      const role: string = data.user?.role;
      if (role && role !== portal) {
        setNotice(
          role === 'commissioner'
            ? t.auth.wrongPortalComm
            : role === 'officer'
              ? t.auth.wrongPortalOfficer
              : t.auth.wrongPortalCitizen,
        );
      }
      onAuthenticated(data.user, true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.auth.loginTitle);
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (reg.password !== reg.confirmPassword) {
      setError(t.auth.passwordsMismatch);
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...reg, language: lang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.auth.signupTitle);
      if (data.sessionToken) setSessionToken(data.sessionToken);
      onAuthenticated(data.user, true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.auth.signupTitle);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.auth.forgotTitle);
      setNotice(data.message);
      if (data.previewResetToken) setResetToken(data.previewResetToken);
      setTokenRequested(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.auth.forgotTitle);
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: resetToken,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.auth.forgotTitle);
      setNotice(data.message);
      setTokenRequested(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.auth.forgotTitle);
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify(invite),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.auth.tabInvite);
      if (data.sessionToken) setSessionToken(data.sessionToken);
      onAuthenticated(data.user, true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.auth.tabInvite);
    } finally {
      setBusy(false);
    }
  };

  const handleClaimCommissioner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/claim-commissioner', {
        method: 'POST',
        body: JSON.stringify(claim),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.auth.tabAdminSetup);
      if (data.sessionToken) setSessionToken(data.sessionToken);
      onRefreshOverview();
      onAuthenticated(data.user, true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.auth.tabAdminSetup);
    } finally {
      setBusy(false);
    }
  };

  const heading =
    mode === 'forgot-password'
      ? t.auth.forgotTitle
      : portal === 'officer'
        ? t.auth.officerSignInTitle
        : portal === 'commissioner'
          ? t.auth.commSignInTitle
          : mode === 'signup'
            ? t.auth.signupTitle
            : t.auth.citizenSignInTitle;

  const portalAccent =
    portal === 'officer'
      ? 'text-[#047857]'
      : portal === 'commissioner'
        ? 'text-[#B45309]'
        : 'text-[#1D4ED8]';

  const submitButtonClass =
    portal === 'officer'
      ? 'bg-[#047857] hover:bg-[#065F46]'
      : portal === 'commissioner'
        ? 'bg-[#12265E] hover:bg-[#1E3A8A]'
        : 'bg-[#1D4ED8] hover:bg-[#1E40AF]';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EEF4FF] via-[#F2F6FC] to-[#ECFDF5] flex flex-col">
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="text-slate-500 hover:text-[#12265E] cursor-pointer"
            aria-label={t.nav.backToHome}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <BrandLogo variant="dark" />
        </div>
        <LanguageSwitcher lang={lang} onChange={onChangeLang} />
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-2xl bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 shadow-lg shadow-[#12265E]/[0.06]">
          <div className="mb-6">
            <p className={`text-xs font-semibold mb-1 ${portalAccent}`}>
              C.A.R. · {t.brandFull}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#12265E]">
              {heading}
            </h1>
            <p className="text-xs text-slate-500 mt-1">{t.auth.subtitle}</p>
          </div>

          {/* Three Separate Role Portal Buttons */}
          {mode !== 'forgot-password' && (
            <div className="mb-6">
              <p className="text-[11px] font-semibold text-slate-500 mb-2.5">
                {t.auth.choosePortalLabel}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectPortal('citizen')}
                  className={`flex flex-col items-start gap-1 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    portal === 'citizen'
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-md shadow-[#1D4ED8]/20'
                      : 'bg-[#F8FAFF] border-slate-200 text-[#12265E] hover:border-[#1D4ED8]/60 hover:bg-[#EFF6FF]'
                  }`}
                >
                  <Users className={`w-4 h-4 ${portal === 'citizen' ? 'text-[#FDE68A]' : 'text-[#1D4ED8]'}`} />
                  <span className="text-xs font-bold leading-tight whitespace-nowrap">
                    {t.auth.portalCitizenBtn}
                  </span>
                  <span className={`text-[11px] leading-tight ${portal === 'citizen' ? 'text-white/85' : 'text-slate-500'}`}>
                    {t.auth.portalCitizenSub}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectPortal('officer')}
                  className={`flex flex-col items-start gap-1 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    portal === 'officer'
                      ? 'bg-[#047857] border-[#047857] text-white shadow-md shadow-[#047857]/20'
                      : 'bg-[#F3FCF8] border-slate-200 text-[#12265E] hover:border-[#047857]/60 hover:bg-[#ECFDF5]'
                  }`}
                >
                  <UserCheck className={`w-4 h-4 ${portal === 'officer' ? 'text-[#FDE68A]' : 'text-[#047857]'}`} />
                  <span className="text-xs font-bold leading-tight whitespace-nowrap">
                    {t.auth.portalOfficerBtn}
                  </span>
                  <span className={`text-[11px] leading-tight ${portal === 'officer' ? 'text-white/85' : 'text-slate-500'}`}>
                    {t.auth.portalOfficerSub}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectPortal('commissioner')}
                  className={`flex flex-col items-start gap-1 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    portal === 'commissioner'
                      ? 'bg-[#12265E] border-[#12265E] text-white shadow-md shadow-[#12265E]/25'
                      : 'bg-[#FFFDF5] border-slate-200 text-[#12265E] hover:border-[#D97706]/60 hover:bg-[#FFFBEB]'
                  }`}
                >
                  <Shield className={`w-4 h-4 ${portal === 'commissioner' ? 'text-[#FBBF24]' : 'text-[#D97706]'}`} />
                  <span className="text-xs font-bold leading-tight whitespace-nowrap">
                    {t.auth.portalCommBtn}
                  </span>
                  <span className={`text-[11px] leading-tight ${portal === 'commissioner' ? 'text-white/85' : 'text-slate-500'}`}>
                    {t.auth.portalCommSub}
                  </span>
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-[#DC2626]/5 border border-[#DC2626]/25 text-xs text-[#DC2626] font-medium">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 p-3 rounded-lg bg-[#047857]/5 border border-[#047857]/25 text-xs text-[#047857] font-medium">
              {notice}
            </div>
          )}

          {/* CITIZEN PORTAL */}
          {mode !== 'forgot-password' && portal === 'citizen' && (
            <div className="space-y-5">
              {mode === 'login' ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleSignIn}
                    className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#12265E] transition-colors cursor-pointer"
                  >
                    <span className="font-bold text-[#1D4ED8]">G</span>
                    {t.auth.continueGoogle}
                  </button>

                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <div className="flex-1 h-px bg-slate-200" />
                    <span>{t.auth.orEmail}</span>
                    <div className="flex-1 h-px bg-slate-200" />
                  </div>

                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.auth.emailLabel}
                      </label>
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-700">
                          {t.auth.passwordLabel}
                        </label>
                        <button
                          type="button"
                          onClick={() => onNavigate('forgot-password')}
                          className="text-xs text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          {t.auth.forgotLink}
                        </button>
                      </div>
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder={t.auth.enterPasswordPh}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className={`w-full py-2.5 text-sm font-semibold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${submitButtonClass}`}
                    >
                      {busy ? t.auth.signingIn : t.auth.portalCitizenBtn}
                    </button>
                  </form>

                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <button
                      type="button"
                      onClick={() => onNavigate('signup')}
                      className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      {t.auth.newCitizenLink}
                    </button>
                    <button
                      type="button"
                      onClick={onGuestExplore}
                      className="text-slate-600 hover:text-[#12265E] underline cursor-pointer"
                    >
                      {t.common.guestAccess}
                    </button>
                  </div>
                </>
              ) : (
                <form onSubmit={handleSignup} className="space-y-3.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleSignIn}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#12265E] cursor-pointer"
                  >
                    <span className="font-bold text-[#1D4ED8]">G</span>
                    {t.auth.quickGoogle}
                  </button>

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.auth.fullName}
                      </label>
                      <input
                        required
                        value={reg.fullName}
                        onChange={(e) => setReg({ ...reg, fullName: e.target.value })}
                        placeholder="Aarav Sharma"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.auth.mobile}
                      </label>
                      <input
                        required
                        value={reg.mobile}
                        onChange={(e) => setReg({ ...reg, mobile: e.target.value })}
                        placeholder="+91 98765 43210"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.auth.emailReq}
                    </label>
                    <input
                      type="email"
                      required
                      value={reg.email}
                      onChange={(e) => setReg({ ...reg, email: e.target.value })}
                      placeholder="name@example.com"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.auth.passMin}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={reg.password}
                        onChange={(e) => setReg({ ...reg, password: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.auth.confirmPass}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={reg.confirmPassword}
                        onChange={(e) => setReg({ ...reg, confirmPassword: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.auth.address}
                    </label>
                    <input
                      required
                      value={reg.address}
                      onChange={(e) => setReg({ ...reg, address: e.target.value })}
                      placeholder={t.auth.addressPh}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.auth.city}
                      </label>
                      <input
                        required
                        value={reg.city}
                        onChange={(e) => setReg({ ...reg, city: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.auth.area}
                      </label>
                      <input
                        required
                        value={reg.areaColony}
                        onChange={(e) => setReg({ ...reg, areaColony: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500">{t.auth.roleNotice}</p>

                  <button
                    type="submit"
                    disabled={busy}
                    className={`w-full py-2.5 text-sm font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60 ${submitButtonClass}`}
                  >
                    {busy ? t.auth.creatingAccount : t.auth.registerCitizen}
                  </button>

                  <div className="pt-3 border-t border-slate-200 text-xs text-slate-600 text-center">
                    {t.auth.alreadyHave}{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('login')}
                      className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      {t.nav.signIn}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* INVITED MUNICIPAL OFFICER PORTAL */}
          {mode !== 'forgot-password' && portal === 'officer' && (
            <div className="space-y-4">
              <div className="flex gap-1 p-1 bg-[#ECFDF5] rounded-lg border border-[#047857]/15">
                <button
                  type="button"
                  onClick={() => setOfficerSubMode('login')}
                  className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    officerSubMode === 'login'
                      ? 'bg-[#047857] text-white shadow-sm'
                      : 'text-[#047857] hover:bg-white/70'
                  }`}
                >
                  {t.auth.officerModeSignIn}
                </button>
                <button
                  type="button"
                  onClick={() => setOfficerSubMode('invite')}
                  className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    officerSubMode === 'invite'
                      ? 'bg-[#047857] text-white shadow-sm'
                      : 'text-[#047857] hover:bg-white/70'
                  }`}
                >
                  {t.auth.officerModeInvite}
                </button>
              </div>

              {officerSubMode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#047857]/20 flex items-start gap-2.5 text-xs text-[#065F46]">
                    <UserCheck className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                    <span>{t.auth.officerHint}</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.auth.emailLabel}
                    </label>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="officer.name@city.gov.in"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#047857]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-700">
                        {t.auth.passwordLabel}
                      </label>
                      <button
                        type="button"
                        onClick={() => onNavigate('forgot-password')}
                        className="text-xs text-[#047857] hover:underline cursor-pointer"
                      >
                        {t.auth.forgotLink}
                      </button>
                    </div>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={t.auth.enterPasswordPh}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#047857]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className={`w-full py-2.5 text-sm font-semibold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${submitButtonClass}`}
                  >
                    {busy ? t.auth.signingIn : t.auth.officerModeSignIn}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAcceptInvite} className="space-y-3.5">
                  <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#047857]/20 flex items-start gap-2.5 text-xs text-[#065F46]">
                    <KeyRound className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                    <span>{t.auth.inviteInfo}</span>
                  </div>
                  <input
                    required
                    value={invite.inviteCode}
                    onChange={(e) => setInvite({ ...invite, inviteCode: e.target.value })}
                    placeholder="CAR-XXXXXX-XXXXXX"
                    className="w-full font-mono rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#047857]"
                  />
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      required
                      value={invite.fullName}
                      onChange={(e) => setInvite({ ...invite, fullName: e.target.value })}
                      placeholder={t.auth.officerNamePh}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#047857]"
                    />
                    <input
                      required
                      value={invite.mobile}
                      onChange={(e) => setInvite({ ...invite, mobile: e.target.value })}
                      placeholder={t.auth.officerMobilePh}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#047857]"
                    />
                  </div>
                  <input
                    type="email"
                    required
                    value={invite.email}
                    onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                    placeholder={t.auth.officerEmailPh}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#047857]"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={invite.password}
                    onChange={(e) => setInvite({ ...invite, password: e.target.value })}
                    placeholder={t.auth.setPasswordPh}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#047857]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className={`w-full py-2.5 text-sm font-semibold text-white rounded-lg cursor-pointer ${submitButtonClass}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <UserCheck className="w-4 h-4" />
                      {busy ? t.auth.activating : t.auth.activateOfficer}
                    </span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* MUNICIPAL COMMISSIONER PORTAL */}
          {mode !== 'forgot-password' && portal === 'commissioner' && (
            <div className="space-y-4">
              {overview && !overview.hasCommissioner && (
                <div className="flex gap-1 p-1 bg-[#FFFBEB] rounded-lg border border-[#D97706]/25">
                  <button
                    type="button"
                    onClick={() => setCommSubMode('login')}
                    className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      commSubMode === 'login'
                        ? 'bg-[#12265E] text-white shadow-sm'
                        : 'text-[#12265E] hover:bg-white/70'
                    }`}
                  >
                    {t.auth.commModeSignIn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommSubMode('setup')}
                    className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      commSubMode === 'setup'
                        ? 'bg-[#12265E] text-white shadow-sm'
                        : 'text-[#12265E] hover:bg-white/70'
                    }`}
                  >
                    {t.auth.commModeSetup}
                  </button>
                </div>
              )}

              {commSubMode === 'login' || (overview && overview.hasCommissioner) ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#D97706]/25 flex items-start gap-2.5 text-xs text-[#92400E]">
                    <Shield className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                    <span>{t.auth.commHint}</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.auth.emailLabel}
                    </label>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="commissioner@city.gov.in"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#12265E]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-700">
                        {t.auth.passwordLabel}
                      </label>
                      <button
                        type="button"
                        onClick={() => onNavigate('forgot-password')}
                        className="text-xs text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        {t.auth.forgotLink}
                      </button>
                    </div>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={t.auth.enterPasswordPh}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#12265E]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className={`w-full py-2.5 text-sm font-semibold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${submitButtonClass}`}
                  >
                    {busy ? t.auth.signingIn : t.auth.commModeSignIn}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleClaimCommissioner} className="space-y-3.5">
                  <div className="p-3 rounded-lg bg-[#12265E]/5 border border-[#12265E]/15 flex items-start gap-2.5 text-xs text-[#12265E]">
                    <Shield className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                    <span>{t.auth.claimInfo}</span>
                  </div>
                  <input
                    required
                    value={claim.fullName}
                    onChange={(e) => setClaim({ ...claim, fullName: e.target.value })}
                    placeholder={t.auth.commNamePh}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#12265E]"
                  />
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="email"
                      required
                      value={claim.email}
                      onChange={(e) => setClaim({ ...claim, email: e.target.value })}
                      placeholder="commissioner@city.gov.in"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#12265E]"
                    />
                    <input
                      required
                      value={claim.city}
                      onChange={(e) => setClaim({ ...claim, city: e.target.value })}
                      placeholder={t.auth.commCityPh}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#12265E]"
                    />
                  </div>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={claim.password}
                    onChange={(e) => setClaim({ ...claim, password: e.target.value })}
                    placeholder={t.auth.commPassPh}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#12265E]"
                  />
                  {overview?.commissionerClaimProtected && (
                    <input
                      required
                      value={claim.claimCode}
                      onChange={(e) => setClaim({ ...claim, claimCode: e.target.value })}
                      placeholder={t.auth.commCodePh}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#12265E]"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className={`w-full py-2.5 text-sm font-semibold text-white rounded-lg cursor-pointer ${submitButtonClass}`}
                  >
                    {busy ? t.auth.settingUp : t.auth.claimBtn}
                  </button>
                </form>
              )}
            </div>
          )}

          {mode === 'forgot-password' && (
            <div className="space-y-4">
              {!tokenRequested ? (
                <form onSubmit={handleRequestReset} className="space-y-4">
                  <p className="text-sm text-slate-600">{t.auth.forgotIntro}</p>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#12265E] hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
                  >
                    {busy ? t.auth.generating : t.auth.requestToken}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleCompleteReset} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.auth.resetTokenLabel}
                    </label>
                    <input
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="w-full font-mono text-xs rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t.auth.newPassPh}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder={t.auth.confirmNewPassPh}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                  >
                    {t.auth.resetPassBtn}
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="w-full text-xs text-slate-600 hover:text-[#12265E] underline cursor-pointer pt-2"
              >
                {t.auth.backToSignIn}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
