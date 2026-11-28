import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as authApi from "@/features/auth/api/auth";
import type { Account, LoginInput, RegisterInput } from "@/features/auth/api/auth";

type SessionStatus = "loading" | "authenticated" | "anonymous";

interface AuthContextValue {
  status: SessionStatus;
  account: Account | null;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Loads the current session once, and keeps it in sync after login, register and logout. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [status, setStatus] = useState<SessionStatus>("loading");

  useEffect(() => {
    const controller = new AbortController();
    authApi
      .fetchCurrentAccount(controller.signal)
      .then((current) => {
        setAccount(current);
        setStatus(current ? "authenticated" : "anonymous");
      })
      .catch(() => {
        // Aborted, or the API is down: treat as logged out so the login page still shows.
        if (!controller.signal.aborted) setStatus("anonymous");
      });
    return () => controller.abort();
  }, []);

  const signedIn = useCallback((next: Account) => {
    setAccount(next);
    setStatus("authenticated");
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      account,
      login: async (input) => signedIn(await authApi.login(input)),
      register: async (input) => signedIn(await authApi.register(input)),
      logout: async () => {
        await authApi.logout();
        setAccount(null);
        setStatus("anonymous");
      },
    }),
    [status, account, signedIn],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = use(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
