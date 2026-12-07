import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  fetchMeRequest,
  googleLoginRequest,
  loginRequest,
  registerRequest,
  type AuthResponse,
  type AuthUser,
  type LoginPayload,
  type RegisterPayload,
} from "../api/auth";
import { ApiClientError, getToken, setToken } from "../api/client";
import { signInWithGoogleIdToken, signOutFirebase } from "../lib/firebase";

export interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  isCheckingSession: boolean;
  signInWithEmail: (payload: LoginPayload) => Promise<AuthResponse>;
  registerWithEmail: (payload: RegisterPayload) => Promise<AuthResponse>;
  signInWithGoogle: () => Promise<AuthResponse>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(() => Boolean(getToken()));

  const applySession = useCallback(
    (response: AuthResponse): AuthResponse => {
      setToken(response.token);
      setTokenState(response.token);
      setUser(response.user);
      queryClient.clear();
      return response;
    },
    [queryClient],
  );

  const signOut = useCallback(() => {
    setToken(null);
    setTokenState(null);
    setUser(null);
    queryClient.clear();
    void signOutFirebase();
  }, [queryClient]);

  useEffect(() => {
    if (!token) {
      setIsCheckingSession(false);
      return;
    }

    let cancelled = false;
    setIsCheckingSession(true);

    fetchMeRequest()
      .then(({ user: claims }) => {
        if (cancelled) return;
        setUser((prev) =>
          prev && prev.userId === claims.sub
            ? prev
            : {
                userId: claims.sub,
                email: claims.email,
                role: claims.role,
                loginProvider: prev?.loginProvider ?? "email",
              },
        );
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiClientError && error.status === 401) {
          signOut();
        }
      })
      .finally(() => {
        if (!cancelled) setIsCheckingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, signOut]);

  useEffect(() => {
    const onStorage = () => {
      const nextToken = getToken();
      setTokenState(nextToken);
      if (!nextToken) setUser(null);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const signInWithEmail = useCallback(
    async (payload: LoginPayload): Promise<AuthResponse> => {
      const response = await loginRequest(payload);
      return applySession(response);
    },
    [applySession],
  );

  const registerWithEmail = useCallback(
    async (payload: RegisterPayload): Promise<AuthResponse> => {
      const response = await registerRequest(payload);
      return applySession(response);
    },
    [applySession],
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthResponse> => {
    const idToken = await signInWithGoogleIdToken();
    const response = await googleLoginRequest(idToken);
    return applySession(response);
  }, [applySession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token),
      isCheckingSession,
      signInWithEmail,
      registerWithEmail,
      signInWithGoogle,
      signOut,
    }),
    [
      token,
      user,
      isCheckingSession,
      signInWithEmail,
      registerWithEmail,
      signInWithGoogle,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
