import { useState } from "react";
import { AlertTriangle, Check, Copy, Database, KeyRound, Shirt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { supabaseConfigStatus } from "@/integrations/supabase/client";
import { APP_ARABIC_NAME, APP_NAME } from "@/lib/constants";

const ENV_SNIPPET = `VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_APP_NAME=Wardrobe OS`;

export function SetupRequiredScreen() {
  const [copied, setCopied] = useState(false);

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(ENV_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-background px-4 py-8 sm:py-14 flex items-center justify-center"
    >
      <div className="w-full max-w-2xl space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="h-14 w-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
            <Shirt className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {APP_ARABIC_NAME} — {APP_NAME}
            </h1>
            <p className="text-sm text-muted-foreground">
              إعداد الاتصال بقاعدة البيانات مطلوب لتشغيل التطبيق
            </p>
          </div>
        </div>

        <Card className="border-status-warning/30">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <AlertTriangle className="h-5 w-5 text-status-warning shrink-0" />
                <span>متغيرات البيئة غير مضبوطة</span>
              </CardTitle>
              <Badge variant="warning">يحتاج إعداد أولي</Badge>
            </div>
            <CardDescription>
              لم يتم العثور على مفاتيح مشروع Supabase الصالحة في ملف البيئة.
              أضف المتغيرات التالية في ملف{" "}
              <code className="px-1.5 py-0.5 rounded bg-muted text-foreground font-mono text-xs">
                .env.local
              </code>{" "}
              أو في إعدادات النشر:
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-muted-foreground">
                المتغيرات المفقودة أو غير الصالحة:
              </div>
              <div className="flex flex-wrap gap-2">
                {supabaseConfigStatus.missingVars.map((envVar) => (
                  <Badge
                    key={envVar}
                    variant="dirty"
                    className="font-mono text-xs"
                  >
                    {envVar}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>نموذج ملف .env.local</span>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleCopyEnv}
                  className="h-8 gap-1.5 text-xs"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-status-clean" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>نسخ النموذج</span>
                    </>
                  )}
                </Button>
              </div>
              <pre
                dir="ltr"
                className="overflow-x-auto rounded-xl border bg-muted/60 p-3.5 text-xs font-mono text-foreground leading-relaxed"
              >
                {ENV_SNIPPET}
              </pre>
            </div>

            <div className="rounded-xl border bg-secondary/40 p-4 space-y-2 text-xs sm:text-sm text-muted-foreground">
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <Database className="h-4 w-4 text-primary" />
                <span>خطوات التشغيل السريعة</span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                <li>
                  أنشئ مشروعاً في Supabase وانسخ{" "}
                  <span className="font-mono text-foreground">Project URL</span>{" "}
                  و{" "}
                  <span className="font-mono text-foreground">anon key</span>.
                </li>
                <li>
                  نفّذ ملف{" "}
                  <span className="font-mono text-foreground">
                    supabase/schema.sql
                  </span>{" "}
                  في محرر SQL لإنشاء الجداول والدوال وحاوية الصور الخاصة.
                </li>
                <li>
                  أضف المتغيرات في{" "}
                  <span className="font-mono text-foreground">.env.local</span>{" "}
                  ثم أعد تشغيل الخادم (<span className="font-mono">npm run dev</span>).
                </li>
                <li>
                  ملاحظة أمنية: أسرار بوت تيليغرام و{" "}
                  <span className="font-mono text-foreground">
                    SERVICE_ROLE_KEY
                  </span>{" "}
                  تُحفظ فقط في{" "}
                  <span className="font-mono text-foreground">
                    Supabase Secrets
                  </span>{" "}
                  وليس ببادئة{" "}
                  <span className="font-mono text-foreground">VITE_</span>.
                </li>
              </ol>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
