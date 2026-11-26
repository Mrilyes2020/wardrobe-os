import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Download, Loader2, Save, Upload } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  useUpdateUserSettings,
  useUserSettings,
} from "@/hooks/useSettings";
import { useTheme } from "@/hooks/useTheme";
import { BACKUP_EXPORT_NOTE_AR } from "@/lib/backup";
import { THEME_LABELS, TRAVEL_LOCATION_LABELS } from "@/lib/constants";
import { backupService } from "@/services/backupService";
import type { ThemePreference, TravelLocation } from "@/types/wardrobe";
import { toast } from "sonner";

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function SettingsPage() {
  const { data: settings } = useUserSettings();
  const updateSettings = useUpdateUserSettings();
  const { theme, setTheme } = useTheme();

  const [currentLocation, setCurrentLocation] =
    useState<TravelLocation>("dorm");
  const [universityCity, setUniversityCity] = useState("Boumerdes");
  const [homeCity, setHomeCity] = useState("Bou Saada");
  const [telegramId, setTelegramId] = useState("");
  const [dailyReminder, setDailyReminder] = useState(true);
  const [dailyTime, setDailyTime] = useState("22:00");
  const [laundryReminder, setLaundryReminder] = useState(true);
  const [lowStockReminder, setLowStockReminder] = useState(true);
  const [lowStockThreshold, setLowStockThreshold] = useState(3);
  const [travelReminder, setTravelReminder] = useState(true);

  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setCurrentLocation(settings.current_location);
    setUniversityCity(settings.university_city);
    setHomeCity(settings.home_city);
    setTelegramId(settings.telegram_id ? String(settings.telegram_id) : "");
    setDailyReminder(settings.daily_reminder_enabled);
    setDailyTime(settings.daily_reminder_time || "22:00");
    setLaundryReminder(settings.laundry_reminder_enabled);
    setLowStockReminder(settings.low_stock_reminder_enabled);
    setLowStockThreshold(settings.low_stock_threshold ?? 3);
    setTravelReminder(settings.travel_reminder_enabled);
  }, [settings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await updateSettings.mutateAsync({
      current_location: currentLocation,
      university_city: universityCity.trim() || "Boumerdes",
      home_city: homeCity.trim() || "Bou Saada",
      telegram_id: telegramId.trim() ? Number(telegramId.trim()) : null,
      daily_reminder_enabled: dailyReminder,
      daily_reminder_time: dailyTime,
      laundry_reminder_enabled: laundryReminder,
      low_stock_reminder_enabled: lowStockReminder,
      low_stock_threshold: Math.max(1, lowStockThreshold),
      travel_reminder_enabled: travelReminder,
      theme,
    });
  };

  const handleExport = async (
    kind: "json" | "clothes_csv" | "wear_csv" | "laundry_csv"
  ) => {
    setExporting(true);
    try {
      const res = await backupService.exportBackupData();
      const stamp = new Date().toISOString().slice(0, 10);
      if (kind === "json") {
        downloadTextFile(
          `wardrobe-os-backup-${stamp}.json`,
          res.jsonContent,
          "application/json;charset=utf-8"
        );
      } else if (kind === "clothes_csv") {
        downloadTextFile(
          `wardrobe-clothes-${stamp}.csv`,
          res.clothesCsv,
          "text/csv;charset=utf-8"
        );
      } else if (kind === "wear_csv") {
        downloadTextFile(
          `wardrobe-wear-history-${stamp}.csv`,
          res.wearHistoryCsv,
          "text/csv;charset=utf-8"
        );
      } else {
        downloadTextFile(
          `wardrobe-laundry-${stamp}.csv`,
          res.laundryHistoryCsv,
          "text/csv;charset=utf-8"
        );
      }
      toast.success("تم تصدير النسخة الاحتياطية بنجاح");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "تعذر تصدير النسخة الاحتياطية."
      );
    } finally {
      setExporting(false);
    }
  };

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const result = await backupService.restoreClothesFromBackup(text);
      toast.success(result.summaryAr);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "تعذر استعادة النسخة الاحتياطية."
      );
    } finally {
      setRestoring(false);
      e.target.value = "";
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">الإعدادات</h1>
        <p className="text-sm text-muted-foreground">
          تخصيص الموقع الحالي، التذكيرات، المظهر، والنسخ الاحتياطي.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">الموقع والحساب</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>موقعي الحالي</Label>
                <Select
                  value={currentLocation}
                  onValueChange={(v) => setCurrentLocation(v as TravelLocation)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dorm">
                      {TRAVEL_LOCATION_LABELS.dorm}
                    </SelectItem>
                    <SelectItem value="home">
                      {TRAVEL_LOCATION_LABELS.home}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="telegramId">معرف تلغرام (Telegram ID)</Label>
                <Input
                  id="telegramId"
                  dir="ltr"
                  value={telegramId}
                  onChange={(e) => setTelegramId(e.target.value)}
                  placeholder="123456789"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="uniCity">مدينة الجامعة</Label>
                <Input
                  id="uniCity"
                  value={universityCity}
                  onChange={(e) => setUniversityCity(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="homeCity">مدينة المنزل</Label>
                <Input
                  id="homeCity"
                  value={homeCity}
                  onChange={(e) => setHomeCity(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>المظهر (Theme)</Label>
              <Select
                value={theme}
                onValueChange={(v) => setTheme(v as ThemePreference)}
              >
                <SelectTrigger className="sm:w-60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(
                    Object.entries(THEME_LABELS) as Array<
                      [ThemePreference, string]
                    >
                  ).map(([val, label]) => (
                    <SelectItem key={val} value={val}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">التذكيرات الذكية (توقيت الجزائر)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label>تذكير نهاية اليوم</Label>
                <p className="text-xs text-muted-foreground">
                  تنبيه عند بقاء ملابس بحالة أرتديها الآن
                </p>
              </div>
              <Switch
                checked={dailyReminder}
                onCheckedChange={setDailyReminder}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>وقت التذكير اليومي</Label>
                <Input
                  type="time"
                  value={dailyTime}
                  onChange={(e) => setDailyTime(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>حد تنبيه نقص الملابس النظيفة</Label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={lowStockThreshold}
                  onChange={(e) =>
                    setLowStockThreshold(Math.max(1, Number(e.target.value) || 3))
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <Label>تذكير تراكم الغسيل</Label>
              <Switch
                checked={laundryReminder}
                onCheckedChange={setLaundryReminder}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>تذكير نقص الملابس النظيفة</Label>
              <Switch
                checked={lowStockReminder}
                onCheckedChange={setLowStockReminder}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>تذكير تجهيز حقيبة السفر</Label>
              <Switch
                checked={travelReminder}
                onCheckedChange={setTravelReminder}
              />
            </div>

            <Button
              type="submit"
              disabled={updateSettings.isPending}
              className="gap-2"
            >
              {updateSettings.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>حفظ الإعدادات</span>
            </Button>
          </CardContent>
        </Card>
      </form>

      {/* Backup & Restore */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">النسخ الاحتياطي والاستعادة</CardTitle>
          <CardDescription>{BACKUP_EXPORT_NOTE_AR}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={() => handleExport("json")}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              <span>تصدير JSON كامل</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={() => handleExport("clothes_csv")}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              <span>تصدير الملابس CSV</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={() => handleExport("wear_csv")}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              <span>سجل اللبس CSV</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={() => handleExport("laundry_csv")}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              <span>سجل الغسيل CSV</span>
            </Button>
          </div>

          <div className="border-t pt-4">
            <Label className="inline-flex items-center gap-2 cursor-pointer rounded-xl border px-4 py-2 text-sm hover:bg-muted/50">
              <Upload className="h-4 w-4" />
              <span>
                {restoring
                  ? "جاري الاستعادة..."
                  : "استعادة من ملف JSON (دون تكرار القطع)"}
              </span>
              <input
                type="file"
                accept="application/json,.json"
                disabled={restoring}
                onChange={handleImportJson}
                className="hidden"
              />
            </Label>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
