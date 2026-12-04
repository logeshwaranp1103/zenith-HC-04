import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type UserRole = 'doctor' | 'patient';
export type PatientLanguage = 'en' | 'ta' | 'hi';

export const SESSION_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes inactivity timeout

export interface DemoUser {
  id: string;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  title: string;
  linkedPatientId?: string;
  permissionsSummary: string;
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: 'USR-DOC',
    email: 'doctor@medsafe.demo',
    password: 'Demo@1234',
    name: 'Dr. Priya Nair',
    role: 'doctor',
    title: 'Attending Physician',
    permissionsSummary:
      'Run safety checks, review and share alerts with patients, resolve Manual Review Queue, and inspect Evaluation Dashboard.',
  },
  {
    id: 'USR-PAT',
    email: 'patient@medsafe.demo',
    password: 'Demo@1234',
    name: 'Arjun Kumar',
    role: 'patient',
    title: 'Patient Record PT-0001',
    linkedPatientId: 'PT-0001',
    permissionsSummary:
      'Read-only view of matched medicines and plain-language safety notes shared by your doctor.',
  },
];

export type AuthUser = Omit<DemoUser, 'password'>;

export function getHomePathForRole(role: UserRole): string {
  return role === 'patient' ? '/my-medicines' : '/dashboard';
}

interface AuthState {
  user: AuthUser | null;
  lastActivityAt: number;
  patientLanguage: PatientLanguage;
  sessionTimedOutMessage: string | null;
  login: (email: string, password: string) => { ok: boolean; error?: string; user?: AuthUser };
  logout: (timedOut?: boolean) => void;
  touchActivity: () => void;
  setPatientLanguage: (lang: PatientLanguage) => void;
  clearTimeoutMessage: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      lastActivityAt: Date.now(),
      patientLanguage: 'en',
      sessionTimedOutMessage: null,

      login: (email, password) => {
        const cleanEmail = email.trim().toLowerCase();
        const found = DEMO_USERS.find(
          (u) => u.email.toLowerCase() === cleanEmail && u.password === password
        );
        if (!found) {
          return {
            ok: false,
            error:
              'We could not match that email and password. Select an account below or check your credentials.',
          };
        }
        const { password: _pw, ...safeUser } = found;
        set({
          user: safeUser,
          lastActivityAt: Date.now(),
          sessionTimedOutMessage: null,
        });
        return { ok: true, user: safeUser };
      },

      logout: (timedOut = false) =>
        set({
          user: null,
          sessionTimedOutMessage: timedOut
            ? 'Your session timed out after 15 minutes of inactivity to protect clinical privacy.'
            : null,
        }),

      touchActivity: () => set({ lastActivityAt: Date.now() }),

      setPatientLanguage: (lang) => set({ patientLanguage: lang }),

      clearTimeoutMessage: () => set({ sessionTimedOutMessage: null }),
    }),
    {
      name: 'medsafe_auth_session_v2',
    }
  )
);
