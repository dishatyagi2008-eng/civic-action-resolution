import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  FilePlus2,
  FileText,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Shield,
  User,
  X,
} from 'lucide-react';
import type {
  AppNotification,
  AppRoute,
  ComplaintSummary,
  LanguageCode,
  PublicOverview,
  UserProfile,
} from './types/car.ts';
import { apiFetch, auth, firebaseLogOut, setSessionToken } from './lib/firebase.ts';
import { useT } from './lib/i18n.ts';
import { AuthPages, type AuthPortal } from './components/AuthPages.tsx';
import { BrandLogo } from './components/BrandLogo.tsx';
import { ChatbotView } from './components/ChatbotView.tsx';
import { CitizenDashboard } from './components/CitizenDashboard.tsx';
import { CommissionerDashboard } from './components/CommissionerDashboard.tsx';
import { ComplaintDetail } from './components/ComplaintDetail.tsx';
import { ComplaintForm } from './components/ComplaintForm.tsx';
import { InfoPages } from './components/InfoPages.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { OfficerDashboard } from './components/OfficerDashboard.tsx';
import {
  NotificationsView,
  ProfileSettingsView,
} from './components/ProfileSettingsNotifications.tsx';
import { LanguageSwitcher } from './components/StatusMeta.tsx';
import { WelcomeTour } from './components/WelcomeTour.tsx';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [authPortal, setAuthPortal] = useState<AuthPortal>('citizen');
  const [selectedComplaintId, setSelectedComplaintId] = useState<number | null>(null);
  const [lang, setLang] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem('car_lang');
    return saved === 'hi' || saved === 'hinglish' ? saved : 'en';
  });
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [complaints, setComplaints] = useState<ComplaintSummary[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<{ title: string; emergency?: boolean } | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const t = useT(lang);

  useEffect(() => {
    document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  }, [lang]);

  useEffect(() => {
    const handler = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/public/overview');
      if (res.ok) {
        setOverview(await res.json());
      }
    } catch {
      // Ignore transient network error during boot
    }
  }, []);

  const loadUserComplaints = useCallback(async () => {
    try {
      const res = await apiFetch('/api/complaints');
      if (res.ok) {
        const data = await res.json();
        setComplaints(data.complaints ?? []);
      }
    } catch {
      // Ignore
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiFetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    const initAuth = async () => {
      try {
        await auth.authStateReady();
        const res = await apiFetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(data.user);
            if (data.user.language) setLang(data.user.language);
          }
        }
      } catch {
        // Signed out
      } finally {
        setAuthChecked(true);
      }
    };
    void initAuth();
  }, [loadOverview]);

  useEffect(() => {
    if (!user) return;
    void loadUserComplaints();
    void loadNotifications();
  }, [user, loadUserComplaints, loadNotifications]);

  useEffect(() => {
    if (!user) return;
    const es = new EventSource('/api/events', { withCredentials: true });
    es.addEventListener('emergency:alert', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data);
        setLiveToast({
          title: `${t.common.emergencyToastPrefix}: ${payload.ticketId} — ${payload.title}`,
          emergency: true,
        });
      } catch {
        // ignore
      }
      void loadUserComplaints();
      void loadNotifications();
      void loadOverview();
    });
    es.addEventListener('complaint:new', () => {
      void loadUserComplaints();
      void loadNotifications();
      void loadOverview();
    });
    es.addEventListener('complaint:updated', () => {
      void loadUserComplaints();
      void loadNotifications();
      void loadOverview();
    });
    es.addEventListener('message:new', () => {
      void loadUserComplaints();
      void loadNotifications();
    });
    return () => es.close();
  }, [user, loadNotifications, loadOverview, loadUserComplaints, t.common.emergencyToastPrefix]);

  const handleChangeLang = (next: LanguageCode) => {
    setLang(next);
    localStorage.setItem('car_lang', next);
    if (user) {
      void apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ language: next }),
      });
    }
  };

  const defaultRouteForRole = (u: UserProfile): AppRoute => {
    if (u.role === 'commissioner') return 'commissioner-dashboard';
    if (u.role === 'officer') return 'officer-dashboard';
    return 'dashboard';
  };

  const handleAuthenticated = (authedUser: UserProfile, isNewLogin: boolean) => {
    setUser(authedUser);
    setGuestMode(false);
    if (authedUser.language) setLang(authedUser.language);
    void loadUserComplaints();
    void loadNotifications();
    void loadOverview();
    if (isNewLogin && !authedUser.onboardingDone) {
      setRoute('welcome');
    } else {
      setRoute(defaultRouteForRole(authedUser));
    }
  };

  const handleCompleteTour = async () => {
    if (user) {
      try {
        const res = await apiFetch('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ onboardingDone: true }),
        });
        if (res.ok) {
          const d = await res.json();
          if (d.user) setUser(d.user);
        }
      } catch {
        // Proceed even if offline
      }
      setRoute(defaultRouteForRole(user));
    } else {
      setRoute('landing');
    }
  };

  const handleSignOut = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    try {
      await firebaseLogOut();
    } catch {
      // ignore
    }
    setSessionToken(null);
    setUser(null);
    setGuestMode(false);
    setComplaints([]);
    setNotifications([]);
    setSelectedComplaintId(null);
    setRoute('landing');
  };

  const handleNavigate = (target: AppRoute) => {
    setMobileMenuOpen(false);
    const publicRoutes: AppRoute[] = [
      'landing',
      'about',
      'how-it-works',
      'help',
      'login',
      'signup',
      'forgot-password',
      'chatbot',
    ];
    if (!user && !guestMode && !publicRoutes.includes(target)) {
      setRoute('login');
      return;
    }
    if (!user && guestMode && !publicRoutes.includes(target)) {
      setRoute('signup');
      return;
    }
    if (
      user?.role === 'citizen' &&
      ['officer-dashboard', 'emergency-queue', 'commissioner-dashboard', 'analytics', 'reports'].includes(
        target,
      )
    ) {
      setRoute('dashboard');
      return;
    }
    if (
      user?.role === 'officer' &&
      ['commissioner-dashboard', 'analytics', 'reports'].includes(target)
    ) {
      setRoute('officer-dashboard');
      return;
    }
    setRoute(target);
  };

  const openComplaintDetail = (id: number) => {
    setSelectedComplaintId(id);
    setRoute('complaint-detail');
    setMobileMenuOpen(false);
  };

  const handleMarkNotificationRead = async (id: number) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const QuotaBanner = gmpQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#F2F6FC] flex items-center justify-center text-sm text-slate-500">
        {t.common.loading}
      </div>
    );
  }

  if (route === 'landing') {
    return (
      <>
        {QuotaBanner}
        <LandingPage
          lang={lang}
          onChangeLang={handleChangeLang}
          overview={overview}
          user={user}
          onNavigate={(target) => {
            if (target === 'login' || target === 'signup') setAuthPortal('citizen');
            handleNavigate(target);
          }}
          onOpenAuthPortal={(authMode, portal) => {
            setAuthPortal(portal);
            setRoute(authMode);
          }}
          onGuestExplore={() => {
            setGuestMode(true);
            setRoute('about');
          }}
        />
      </>
    );
  }

  if (route === 'login' || route === 'signup' || route === 'forgot-password') {
    return (
      <>
        {QuotaBanner}
        <AuthPages
          mode={route}
          initialPortal={authPortal}
          lang={lang}
          onChangeLang={handleChangeLang}
          overview={overview}
          onAuthenticated={handleAuthenticated}
          onGuestExplore={() => {
            setGuestMode(true);
            setRoute('about');
          }}
          onNavigate={handleNavigate}
          onRefreshOverview={() => void loadOverview()}
        />
      </>
    );
  }

  if ((route === 'welcome' || route === 'tour') && user) {
    return (
      <WelcomeTour user={user} lang={lang} onComplete={() => void handleCompleteTour()} />
    );
  }

  const navItems: Array<{ id: AppRoute; label: string; icon: typeof Home; red?: boolean }> =
    user?.role === 'commissioner'
      ? [
          { id: 'commissioner-dashboard', label: t.nav.commandCentre, icon: Shield },
          { id: 'analytics', label: t.nav.analytics, icon: BarChart3 },
          { id: 'officer-dashboard', label: t.nav.allComplaints, icon: LayoutDashboard },
          { id: 'emergency-queue', label: t.nav.emergencyQueue, icon: AlertTriangle, red: true },
          { id: 'reports', label: t.nav.reportsInvites, icon: FileText },
          { id: 'chatbot', label: t.common.assistant, icon: Bot },
          { id: 'notifications', label: t.common.notifications, icon: Bell },
          { id: 'profile', label: t.common.profile, icon: User },
          { id: 'settings', label: t.common.settings, icon: Settings },
        ]
      : user?.role === 'officer'
        ? [
            { id: 'officer-dashboard', label: t.nav.officerConsole, icon: LayoutDashboard },
            { id: 'emergency-queue', label: t.nav.emergencyQueue, icon: AlertTriangle, red: true },
            { id: 'chatbot', label: t.common.assistant, icon: Bot },
            { id: 'notifications', label: t.common.notifications, icon: Bell },
            { id: 'how-it-works', label: t.nav.workflowGuide, icon: HelpCircle },
            { id: 'profile', label: t.common.profile, icon: User },
            { id: 'settings', label: t.common.settings, icon: Settings },
          ]
        : user
          ? [
              { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
              { id: 'report', label: t.citizenCards.reportTitle, icon: FilePlus2 },
              { id: 'emergency', label: t.citizenCards.emergencyTitle, icon: AlertTriangle, red: true },
              { id: 'my-complaints', label: t.nav.myComplaints, icon: MessageSquare },
              { id: 'chatbot', label: t.common.assistant, icon: Bot },
              { id: 'notifications', label: t.common.notifications, icon: Bell },
              { id: 'about', label: t.nav.about, icon: Home },
              { id: 'how-it-works', label: t.nav.howItWorks, icon: HelpCircle },
              { id: 'profile', label: t.common.profile, icon: User },
              { id: 'settings', label: t.common.settings, icon: Settings },
            ]
          : [
              { id: 'landing', label: t.nav.home, icon: Home },
              { id: 'about', label: t.nav.about, icon: Shield },
              { id: 'how-it-works', label: t.nav.howItWorks, icon: LayoutDashboard },
              { id: 'help', label: t.common.help, icon: HelpCircle },
              { id: 'chatbot', label: t.common.assistant, icon: Bot },
            ];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#0C1D4F] via-[#12265E] to-[#08122E] text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={() => handleNavigate('landing')}
          className="cursor-pointer"
        >
          <BrandLogo variant="light" />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-white/70 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? item.red
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#1D4ED8] text-white shadow-sm'
                  : item.red
                    ? 'text-red-300 hover:bg-[#DC2626]/20 hover:text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'notifications' && unreadCount > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#DC2626] text-white">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        {user ? (
          <>
            <div className="text-xs">
              <p className="font-semibold text-white truncate">{user.fullName}</p>
              <p className="text-white/60">
                {t.roles[user.role] ?? user.role} · {user.city}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full flex items-center justify-center gap-2 py-2 text-xs font-semibold text-white/90 bg-white/10 hover:bg-white/20 rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t.nav.signOut}
            </button>
          </>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleNavigate('login')}
              className="w-full py-2 text-xs font-semibold text-[#12265E] bg-white rounded-lg cursor-pointer"
            >
              {t.nav.signIn}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('signup')}
              className="w-full py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
            >
              {t.nav.getStarted}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F2F6FC] flex flex-col">
      {QuotaBanner}

      {liveToast && (
        <div
          className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-xl p-4 shadow-lg flex items-start justify-between gap-3 text-white text-xs ${
            liveToast.emergency ? 'bg-[#DC2626]' : 'bg-[#12265E]'
          }`}
        >
          <p className="font-semibold">{liveToast.title}</p>
          <button
            type="button"
            onClick={() => setLiveToast(null)}
            className="text-white/80 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 flex">
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
          {SidebarContent}
        </aside>

        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-64 h-full">{SidebarContent}</div>
            <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden text-[#12265E] cursor-pointer"
                aria-label={t.nav.openMenu}
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="text-xs font-medium text-slate-500 truncate">
                C.A.R. · {t.brandFull}
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <LanguageSwitcher lang={lang} onChange={handleChangeLang} />
              {user && (
                <button
                  type="button"
                  onClick={() => handleNavigate('notifications')}
                  className="relative p-2 text-slate-600 hover:text-[#12265E] cursor-pointer"
                  aria-label={t.common.notifications}
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#DC2626]" />
                  )}
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {(route === 'dashboard' || route === 'my-complaints') && user && (
              <CitizenDashboard
                user={user}
                lang={lang}
                complaints={complaints}
                departments={overview?.departments ?? []}
                onNavigate={handleNavigate}
                onOpenComplaint={openComplaintDetail}
              />
            )}

            {(route === 'report' || route === 'emergency') && user && (
              <ComplaintForm
                isEmergencyMode={route === 'emergency'}
                user={user}
                lang={lang}
                areas={overview?.areas ?? []}
                onSubmitted={(id) => {
                  void loadUserComplaints();
                  void loadNotifications();
                  void loadOverview();
                  openComplaintDetail(id);
                }}
                onNavigate={handleNavigate}
              />
            )}

            {(route === 'complaint-detail' || route === 'communication') &&
              user &&
              selectedComplaintId && (
                <ComplaintDetail
                  complaintId={selectedComplaintId}
                  user={user}
                  lang={lang}
                  departments={overview?.departments ?? []}
                  onBack={() => handleNavigate(defaultRouteForRole(user))}
                  onChanged={() => {
                    void loadUserComplaints();
                    void loadNotifications();
                    void loadOverview();
                  }}
                />
              )}

            {(route === 'officer-dashboard' || route === 'emergency-queue') &&
              user &&
              (user.role === 'officer' || user.role === 'commissioner') && (
                <OfficerDashboard
                  mode={route === 'emergency-queue' ? 'emergency-queue' : 'overview'}
                  user={user}
                  lang={lang}
                  complaints={complaints}
                  departments={overview?.departments ?? []}
                  onOpenComplaint={openComplaintDetail}
                />
              )}

            {(route === 'commissioner-dashboard' ||
              route === 'analytics' ||
              route === 'reports') &&
              user &&
              user.role === 'commissioner' && (
                <CommissionerDashboard
                  mode={
                    route === 'analytics'
                      ? 'analytics'
                      : route === 'reports'
                        ? 'reports'
                        : 'overview'
                  }
                  user={user}
                  lang={lang}
                  complaints={complaints}
                  departments={overview?.departments ?? []}
                  onOpenComplaint={openComplaintDetail}
                />
              )}

            {route === 'chatbot' && <ChatbotView lang={lang} user={user} />}

            {route === 'notifications' && user && (
              <NotificationsView
                lang={lang}
                notifications={notifications}
                onMarkRead={(id) => void handleMarkNotificationRead(id)}
                onMarkAllRead={() => void handleMarkAllRead()}
                onOpenComplaint={openComplaintDetail}
              />
            )}

            {(route === 'profile' || route === 'settings') && user && (
              <ProfileSettingsView
                mode={route}
                user={user}
                lang={lang}
                onChangeLang={handleChangeLang}
                onUserUpdated={(u) => setUser(u)}
                onStartTour={() => setRoute('tour')}
              />
            )}

            {(route === 'about' || route === 'how-it-works' || route === 'help') && (
              <InfoPages
                mode={route}
                lang={lang}
                departments={overview?.departments ?? []}
                onNavigate={handleNavigate}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
