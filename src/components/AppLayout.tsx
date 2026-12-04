import {
  BarChart3,
  ClipboardCheck,
  Clock,
  Compass,
  FileHeart,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  PlusCircle,
  ShieldPlus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { MANDATORY_DISCLAIMER } from '@/engine/safetyEngine';
import {
  getHomePathForRole,
  SESSION_TIMEOUT_MS,
  useAuthStore,
} from '@/store/authStore';
import { useWorkflowStore } from '@/store/workflowStore';
import { DemoTour } from './DemoTour';
import { Button, cn } from './ui';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, lastActivityAt, logout, touchActivity } = useAuthStore();
  const manualQueue = useWorkflowStore((s) => s.manualQueue);
  const clearHistory = useWorkflowStore((s) => s.clearHistory);
  const navigate = useNavigate();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearedToast, setClearedToast] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  // Inactivity timeout monitor (15 minutes)
  useEffect(() => {
    if (!user) return;
    const onActivity = () => touchActivity();
    const events: Array<keyof WindowEventMap> = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - useAuthStore.getState().lastActivityAt;
      if (elapsed >= SESSION_TIMEOUT_MS) {
        logout(true);
        navigate('/login');
      }
    }, 30000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
      window.clearInterval(timer);
    };
  }, [user, touchActivity, logout, navigate, lastActivityAt]);

  const pendingCount = manualQueue.filter((q) => q.status === 'pending').length;
  const homePath = user ? getHomePathForRole(user.role) : '/login';

  const navItems =
    user?.role === 'patient'
      ? [
          {
            to: '/my-medicines',
            label: 'My Medicines',
            icon: Pill,
          },
          {
            to: '/doctor-notes',
            label: 'Notes from my doctor',
            icon: FileHeart,
          },
        ]
      : [
          {
            to: '/dashboard',
            label: 'Dashboard',
            icon: LayoutDashboard,
          },
          {
            to: '/check/new',
            label: 'New Safety Check',
            icon: PlusCircle,
          },
          {
            to: '/review-queue',
            label: 'Manual Review Queue',
            icon: ClipboardCheck,
            badge: pendingCount > 0 ? pendingCount : undefined,
          },
          {
            to: '/evaluation',
            label: 'Evaluation',
            icon: BarChart3,
          },
        ];

  const handleLogout = () => {
    logout(false);
    navigate('/login');
  };

  const handleClearLocalData = () => {
    clearHistory();
    setConfirmClearOpen(false);
    setClearedToast(true);
    window.setTimeout(() => setClearedToast(false), 3500);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to={homePath} className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-medical-600 text-white shadow-sm">
                <ShieldPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <span className="block text-sm font-bold tracking-tight text-slate-900">
                  MedSafe
                </span>
                <span className="block text-[11px] font-medium text-slate-500">
                  Second Pair of Eyes
                </span>
              </div>
            </Link>
          </div>

          {user && (
            <div className="flex items-center gap-2.5">
              {user.role === 'doctor' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setTourOpen((v) => !v)}
                  className="hidden sm:inline-flex"
                >
                  <Compass className="h-3.5 w-3.5 text-medical-600" aria-hidden="true" />
                  Quick Guide
                </Button>
              )}

              <div className="hidden text-right md:block">
                <p className="text-sm font-semibold text-slate-900">{user.name}</p>
                <p className="text-xs text-slate-500 capitalize">
                  {user.title} ({user.role})
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        {/* Sidebar */}
        <aside
          aria-label="Primary navigation"
          className={cn(
            'no-print fixed inset-y-16 left-0 z-20 flex w-64 flex-col justify-between border-r border-slate-200 bg-white transition-transform lg:static lg:inset-auto lg:translate-x-0',
            mobileNavOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
          )}
        >
          <nav className="flex flex-col gap-1 p-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-medical-50 text-medical-700 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    )
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {item.label}
                  </span>
                  {'badge' in item && item.badge !== undefined && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Privacy, Timeout & Clear Local Data */}
          <div className="m-4 space-y-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Clock className="h-3.5 w-3.5 text-medical-600" aria-hidden="true" />
                <span>Browser-Local Privacy</span>
              </div>
              <p className="leading-relaxed">
                {user?.role === 'patient'
                  ? 'Read-only personal view. Auto-locks after 15 minutes of inactivity.'
                  : 'All checks and audit logs stay in this browser. Auto-locks after 15 minutes idle.'}
              </p>

              {user?.role === 'doctor' && (
                <div className="pt-1">
                  {!confirmClearOpen ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirmClearOpen(true)}
                      className="w-full text-slate-700 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear local data
                    </Button>
                  ) : (
                    <div className="space-y-1.5 rounded-lg border border-red-200 bg-red-50 p-2">
                      <p className="text-[11px] font-semibold text-red-900">
                        Erase all saved checks, queue, and audit logs?
                      </p>
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={handleClearLocalData}
                          className="flex-1 h-7 text-[11px]"
                        >
                          Confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setConfirmClearOpen(false)}
                          className="flex-1 h-7 text-[11px]"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {clearedToast && (
                <p className="text-[11px] font-semibold text-emerald-700">
                  Local browser checks & audit logs cleared.
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Mandatory Clinical Disclaimer Footer */}
      <footer className="border-t border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-600 sm:px-6">
        <p className="mx-auto max-w-4xl font-medium text-slate-700">{MANDATORY_DISCLAIMER}</p>
        <p className="mt-1 text-slate-400">
          MedSafe – Second Pair of Eyes · Clinical Medication Safety Review
        </p>
      </footer>

      <DemoTour open={tourOpen} onClose={() => setTourOpen(false)} />
    </div>
  );
}
