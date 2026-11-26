import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { getArabicErrorMessage } from "@/lib/utils";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isConfigured: boolean;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setIsLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession ?? null);
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<void> => {
      if (!isSupabaseConfigured) {
        throw new Error(
          "إعدادات الاتصال بـ Supabase غير مكتملة، لا يمكن تسجيل الدخول حالياً."
        );
      }

      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        throw new Error("يرجى إدخال البريد الإلكتروني وكلمة المرور.");
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        throw new Error(
          getArabicErrorMessage(error, "تعذر تسجيل الدخول، تحقق من بياناتك.")
        );
      }

      setSession(data.session ?? null);
    },
    []
  );

  const signOut = useCallback(async (): Promise<void> => {
    if (!isSupabaseConfigured) {
      setSession(null);
      return;
    }

    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(
        getArabicErrorMessage(error, "تعذر تسجيل الخروج، يرجى المحاولة مجدداً.")
      );
    }

    setSession(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isLoading,
      isAuthenticated: Boolean(session?.user),
      isConfigured: isSupabaseConfigured,
      signInWithPassword,
      signOut,
    }),
    [session, isLoading, signInWithPassword, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
