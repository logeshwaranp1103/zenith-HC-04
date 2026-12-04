import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  CopyCheck,
  Eye,
  EyeOff,
  HeartPulse,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  ShieldPlus,
  Stethoscope,
  User,
} from 'lucide-react';
import { Button, Input, cn } from '@/components/ui';
import { MANDATORY_DISCLAIMER } from '@/engine/safetyEngine';
import {
  DEMO_USERS,
  getHomePathForRole,
  useAuthStore,
  type UserRole,
} from '@/store/authStore';

const FEATURE_ROWS = [
  {
    icon: ShieldAlert,
    title: 'Drug interaction checks',
    detail: 'Screens every pair across prescribers for bleeding, metabolic, and QT risks.',
  },
  {
    icon: CopyCheck,
    title: 'Duplicate therapy detection',
    detail: 'Catches overlapping drug classes and repeated active ingredients.',
  },
  {
    icon: Activity,
    title: 'Renal dose review',
    detail: 'Flags kidney-cleared medicines using patient eGFR and dataset thresholds.',
  },
  {
    icon: HeartPulse,
    title: 'Contraindication alerts',
    detail: 'Cross-checks active diagnoses and pregnancy status automatically.',
  },
];

export function LoginPage() {
  const { user, login, sessionTimedOutMessage, clearTimeoutMessage } = useAuthStore();
  const navigate = useNavigate();

  const [selectedRole, setSelectedRole] = useState<UserRole>('doctor');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    setError('');
  };

  const handleUseDemoAccount = (role: UserRole) => {
    const account = DEMO_USERS.find((u) => u.role === role);
    if (!account) return;
    setSelectedRole(role);
    setEmail(account.email);
    setPassword(account.password);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    // Brief micro-feedback for smooth clinical UX
    window.setTimeout(() => {
      const res = login(email, password);
      setIsSubmitting(false);
      if (!res.ok || !res.user) {
        setError(res.error || 'Unable to sign in. Please check your credentials.');
        return;
      }
      navigate(getHomePathForRole(res.user.role));
    }, 180);
  };

  const activeDemo = DEMO_USERS.find((u) => u.role === selectedRole) ?? DEMO_USERS[0];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Compact Mobile/Tablet Header (< lg) */}
      <div
        className="lg:hidden px-5 py-6 text-white relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #0B5FA5 0%, #08467D 100%)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10"
        />
        <div className="relative mx-auto max-w-md flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
            <ShieldPlus className="h-6 w-6 text-white" aria-hidden="true" />
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-100">
              MedSafe – Second Pair of Eyes
            </span>
            <h1 className="text-lg font-bold leading-snug text-white">
              Your second pair of eyes for safer prescribing.
            </h1>
          </div>
        </div>
      </div>

      {/* Main Split-Screen Area */}
      <div className="flex-1 grid lg:grid-cols-2">
        {/* LEFT: Brand Panel (Desktop) */}
        <section
          aria-label="MedSafe overview"
          className="hidden lg:flex flex-col justify-between px-12 py-12 xl:px-16 text-white relative overflow-hidden"
          style={{ background: 'linear-gradient(155deg, #0B5FA5 0%, #08467D 100%)' }}
        >
          {/* Subtle medical cross / soft ambient shapes */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/[0.06]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 bottom-16 h-64 w-64 rounded-full bg-sky-300/[0.08]"
          />
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute right-10 bottom-20 h-44 w-44 text-white/[0.05]"
            viewBox="0 0 100 100"
            fill="currentColor"
          >
            <rect x="38" y="10" width="24" height="80" rx="6" />
            <rect x="10" y="38" width="80" height="24" rx="6" />
          </svg>

          <div className="relative z-10 max-w-lg space-y-10 my-auto">
            {/* Logo */}
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 shadow-sm">
                <ShieldPlus className="h-7 w-7 text-white" aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-bold tracking-tight text-white">MedSafe</p>
                <p className="text-xs font-medium text-sky-100">Second Pair of Eyes</p>
              </div>
            </div>

            {/* Headline & Subtext */}
            <div className="space-y-4">
              <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight text-white">
                Your second pair of eyes for safer prescribing.
              </h1>
              <p className="text-base leading-relaxed text-sky-100">
                Checks a patient&apos;s complete medicine list for interactions, duplicates, kidney-dose concerns and contraindications.
              </p>
            </div>

            {/* 4 Clinical Feature Rows */}
            <ul className="space-y-4">
              {FEATURE_ROWS.map((feat) => {
                const Icon = feat.icon;
                return (
                  <li key={feat.title} className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20">
                      <Icon className="h-4 w-4 text-sky-100" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">{feat.title}</p>
                      <p className="text-xs leading-relaxed text-sky-100/90">{feat.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="relative z-10 max-w-lg pt-8 text-xs font-medium text-sky-100/90 border-t border-white/15">
            Supports clinicians. The doctor always makes the final decision.
          </p>
        </section>

        {/* RIGHT: Centered Login Card */}
        <section className="flex items-center justify-center px-4 py-8 sm:px-8 lg:bg-white">
          <div className="animate-fade-slide w-full max-w-[440px] rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-lg shadow-slate-200/60 space-y-6">
            {/* Card Header */}
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-medical-600 text-white shadow-sm">
                <ShieldPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">Welcome back</h2>
                <p className="text-xs text-slate-600">Sign in to continue to MedSafe</p>
              </div>
            </div>

            {sessionTimedOutMessage && (
              <div
                role="status"
                className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                <span>{sessionTimedOutMessage}</span>
                <button
                  type="button"
                  onClick={clearTimeoutMessage}
                  className="font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Role Switch Segmented Control */}
            <div
              role="group"
              aria-label="Select account role"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1"
            >
              <button
                type="button"
                aria-pressed={selectedRole === 'doctor'}
                onClick={() => handleRoleSwitch('doctor')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all',
                  selectedRole === 'doctor'
                    ? 'bg-white text-medical-700 shadow-sm ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <Stethoscope className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Doctor</span>
              </button>
              <button
                type="button"
                aria-pressed={selectedRole === 'patient'}
                onClick={() => handleRoleSwitch('patient')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all',
                  selectedRole === 'patient'
                    ? 'bg-white text-medical-700 shadow-sm ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Patient</span>
              </button>
            </div>

            {/* Sign-in Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
                  {selectedRole === 'doctor' ? 'Doctor Email' : 'Patient Email'}
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={activeDemo.email}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter password (Demo@1234)"
                    className="pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2 rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Signing in...
                  </>
                ) : (
                  'Sign in'
                )}
              </Button>
            </form>

            {/* Quick Sign-in Accounts */}
            <div className="border-t border-slate-100 pt-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wide text-slate-500">
                  Quick sign-in
                </span>
                <span className="font-mono text-[11px] text-slate-600">
                  Password: <strong>Demo@1234</strong>
                </span>
              </div>

              <div className="space-y-2">
                {DEMO_USERS.map((u) => {
                  const isSelected = u.role === selectedRole;
                  const Icon = u.role === 'doctor' ? Stethoscope : User;
                  return (
                    <div
                      key={u.id}
                      className={cn(
                        'flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors',
                        isSelected
                          ? 'border-medical-300 bg-medical-50/60'
                          : 'border-slate-200 bg-slate-50'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                            u.role === 'doctor'
                              ? 'bg-medical-600 text-white'
                              : 'bg-slate-700 text-white'
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            <span className="capitalize">{u.role}</span> · {u.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-600 truncate">
                            {u.email}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? 'primary' : 'outline'}
                        onClick={() => handleUseDemoAccount(u.role)}
                        className="shrink-0"
                      >
                        Use this account
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-center text-[11px] text-slate-500">
              Browser-local session. Data stays on this device.
            </p>
          </div>
        </section>
      </div>

      {/* Footer spanning both halves */}
      <footer className="border-t border-slate-200 bg-white px-4 py-3.5 text-center text-xs text-slate-600">
        <p className="mx-auto max-w-4xl font-medium text-slate-700">{MANDATORY_DISCLAIMER}</p>
      </footer>
    </div>
  );
}
