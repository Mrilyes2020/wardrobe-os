import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Loader2, Lock, Mail, Shirt } from "lucide-react";
import { SetupRequiredScreen } from "@/components/common/SetupRequiredScreen";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { APP_ARABIC_NAME, APP_NAME } from "@/lib/constants";
import { toast } from "sonner";

export default function LoginPage() {
  const { isAuthenticated, isLoading, isConfigured, signInWithPassword } =
    useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!isConfigured) {
    return <SetupRequiredScreen />;
  }

  if (!isLoading && isAuthenticated) {
    const from =
      (location.state as { from?: { pathname?: string } } | null)?.from
        ?.pathname || "/dashboard";
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await signInWithPassword(email, password);
      toast.success("مرحباً بك في خزانتك الذكية");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "تعذر تسجيل الدخول."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-background flex items-center justify-center px-4 py-10"
    >
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="h-14 w-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
            <Shirt className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">
              {APP_ARABIC_NAME}
            </h1>
            <p className="text-sm text-muted-foreground">
              {APP_NAME} — كل قطعة في مكانها، وكل يوم بطقم مناسب.
            </p>
          </div>
        </div>

        <Card className="shadow-sm">
          <CardHeader className="space-y-1 text-right">
            <CardTitle className="text-lg">تسجيل الدخول الشخصي</CardTitle>
            <CardDescription>
              هذا التطبيق مخصص لحسابك الشخصي فقط بين بومرداس وبوسعادة.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">البريد الإلكتروني</Label>
                <div className="relative">
                  <Mail className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="ps-9 text-left"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">كلمة المرور</Label>
                <div className="relative">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    dir="ltr"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="ps-9 text-left"
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full gap-2"
                disabled={submitting || isLoading}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جاري تسجيل الدخول...</span>
                  </>
                ) : (
                  <span>دخول إلى خزانتي</span>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
