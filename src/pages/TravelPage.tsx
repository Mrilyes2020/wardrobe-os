import { useMemo, useState } from "react";
import { CheckCircle2, Home, Luggage, Plane, XCircle } from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserSettings } from "@/hooks/useSettings";
import {
  useCancelTravelSession,
  useConfirmTravelArrival,
  useCreateTravelSession,
  useToggleTravelItemPacked,
  useTravelSessions,
} from "@/hooks/useTravel";
import { useClothes } from "@/hooks/useWardrobe";
import { useCityWeather } from "@/hooks/useWeather";
import {
  DEFAULT_UNIVERSITY_CITY,
  TRAVEL_LOCATION_LABELS,
  TRAVEL_STATUS_LABELS as TRAVEL_SESSION_STATUS_LABELS,
} from "@/lib/constants";
import { planReturnToDorm, planTripToHome } from "@/lib/travel-planner";
import { formatArabicDate } from "@/lib/utils";
import type { CreateTravelItemInput, TravelLocation } from "@/types/wardrobe";

export default function TravelPage() {
  const { data: settings } = useUserSettings();
  const { data: clothes = [] } = useClothes();
  const { data: sessions = [], isLoading } = useTravelSessions();
  const { data: dormWeather } = useCityWeather(
    settings?.university_city || DEFAULT_UNIVERSITY_CITY
  );

  const createSession = useCreateTravelSession();
  const togglePacked = useToggleTravelItemPacked();
  const confirmArrival = useConfirmTravelArrival();
  const cancelSession = useCancelTravelSession();

  const [direction, setDirection] = useState<"to_home" | "to_dorm">("to_home");
  const [durationDays, setDurationDays] = useState<number>(14);
  const [plannedDate, setPlannedDate] = useState<string>("");
  const [confirmArrivalId, setConfirmArrivalId] = useState<string | null>(null);
  const [cancelTripId, setCancelTripId] = useState<string | null>(null);

  const homePlan = useMemo(() => planTripToHome(clothes), [clothes]);
  const dormPlan = useMemo(
    () => planReturnToDorm(clothes, { durationDays, weather: dormWeather }),
    [clothes, durationDays, dormWeather]
  );

  const handleStartTrip = async () => {
    const origin: TravelLocation = direction === "to_home" ? "dorm" : "home";
    const destination: TravelLocation =
      direction === "to_home" ? "home" : "dorm";

    const items: CreateTravelItemInput[] =
      direction === "to_home"
        ? [
            ...homePlan.dirtyForLaundry.map((i) => ({
              clothing_id: i.id,
              item_role: "dirty_laundry" as const,
            })),
            ...homePlan.cleanToCarry.map((i) => ({
              clothing_id: i.id,
              item_role: "clean_carry" as const,
            })),
          ]
        : dormPlan.recommendedItems.map((i) => ({
            clothing_id: i.id,
            item_role: "clean_carry" as const,
          }));

    await createSession.mutateAsync({
      origin,
      destination,
      plannedDate: plannedDate || null,
      durationDays: direction === "to_dorm" ? durationDays : null,
      items,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          نظام السفر بين بوسعادة وبومرداس
        </h1>
        <p className="text-sm text-muted-foreground">
          جهّز حقيبتك بذكاء ولا يتغير موقع الملابس النهائي إلا بعد تأكيد الوصول.
        </p>
      </div>

      {/* Trip Planner */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">تخطيط رحلة جديدة</CardTitle>
          <CardDescription>اختر اتجاه السفر لعرض القائمة المقترحة</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant={direction === "to_home" ? "default" : "outline"}
              className="justify-start gap-2 h-11"
              onClick={() => setDirection("to_home")}
            >
              <Home className="h-4 w-4" />
              <span>سأسافر إلى المنزل (بوسعادة)</span>
            </Button>
            <Button
              type="button"
              variant={direction === "to_dorm" ? "default" : "outline"}
              className="justify-start gap-2 h-11"
              onClick={() => setDirection("to_dorm")}
            >
              <Plane className="h-4 w-4" />
              <span>سأعود إلى الإقامة (بومرداس)</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {direction === "to_dorm" && (
              <div className="space-y-2">
                <Label>المدة المتوقعة في الإقامة</Label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "أسبوع", days: 7 },
                    { label: "أسبوعان", days: 14 },
                    { label: "شهر", days: 30 },
                  ].map((opt) => (
                    <Button
                      key={opt.days}
                      type="button"
                      size="sm"
                      variant={durationDays === opt.days ? "default" : "outline"}
                      onClick={() => setDurationDays(opt.days)}
                    >
                      {opt.label}
                    </Button>
                  ))}
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={durationDays}
                    onChange={(e) =>
                      setDurationDays(Math.max(1, Number(e.target.value) || 7))
                    }
                    className="w-20 h-9"
                    aria-label="مدة مخصصة بالأيام"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="plannedDate">تاريخ السفر (اختياري)</Label>
              <Input
                id="plannedDate"
                type="date"
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
              />
            </div>
          </div>

          <div className="rounded-xl bg-muted/50 p-3.5 text-xs space-y-1.5">
            {direction === "to_home" ? (
              <>
                <div className="font-semibold">{homePlan.summaryAr}</div>
                <div className="text-muted-foreground">
                  للغسيل: {homePlan.dirtyForLaundry.length} • نظيفة للحمل:{" "}
                  {homePlan.cleanToCarry.length} • تبقى بالإقامة:{" "}
                  {homePlan.stayInDorm.length}
                </div>
              </>
            ) : (
              <>
                <div className="font-semibold">{dormPlan.summaryAr}</div>
                {dormPlan.shortagesAr.length > 0 && (
                  <div className="text-status-warning-foreground">
                    ملاحظات النقص: {dormPlan.shortagesAr.join(" • ")}
                  </div>
                )}
              </>
            )}
          </div>

          <Button
            type="button"
            onClick={handleStartTrip}
            disabled={createSession.isPending}
            className="gap-2"
          >
            <Luggage className="h-4 w-4" />
            <span>إنشاء قائمة تجهيز الحقيبة</span>
          </Button>
        </CardContent>
      </Card>

      {/* Active & Past Sessions */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold">جلسات السفر</h2>

        {isLoading ? (
          <Skeleton className="h-44 w-full rounded-2xl" />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={Luggage}
            title="لا توجد رحلات مسجلة"
            description="أنشئ خطة سفر أعلاه لبدء تجهيز الحقيبة."
          />
        ) : (
          sessions.map((session) => {
            const isActive =
              session.status === "planning" || session.status === "packed";
            const packedCount = session.items.filter((i) => i.is_packed).length;

            return (
              <Card key={session.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">
                        {TRAVEL_LOCATION_LABELS[session.origin]} ←{" "}
                        {TRAVEL_LOCATION_LABELS[session.destination]}
                      </CardTitle>
                      <CardDescription>
                        تم توضيب {packedCount} من {session.items.length} قطعة
                        {session.planned_date
                          ? ` • ${formatArabicDate(session.planned_date)}`
                          : ""}
                      </CardDescription>
                    </div>
                    <Badge
                      variant={
                        session.status === "arrived"
                          ? "clean"
                          : session.status === "cancelled"
                            ? "dirty"
                            : "home"
                      }
                    >
                      {TRAVEL_SESSION_STATUS_LABELS[session.status]}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {session.items.map((item) => (
                      <label
                        key={item.clothing_id}
                        className="flex items-center gap-2.5 rounded-xl border p-2.5 text-xs cursor-pointer"
                      >
                        <Checkbox
                          checked={item.is_packed}
                          disabled={!isActive || togglePacked.isPending}
                          onCheckedChange={(checked) =>
                            togglePacked.mutate({
                              travelId: session.id,
                              clothingId: item.clothing_id,
                              isPacked: Boolean(checked),
                            })
                          }
                        />
                        <span
                          className={
                            item.is_packed
                              ? "line-through text-muted-foreground flex-1 truncate"
                              : "font-medium flex-1 truncate"
                          }
                        >
                          {item.clothing?.name ?? item.clothing_id}
                        </span>
                      </label>
                    ))}
                  </div>

                  {isActive && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setConfirmArrivalId(session.id)}
                        className="gap-1.5"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>تأكيد الوصول</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setCancelTripId(session.id)}
                        className="gap-1.5 text-destructive"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>إلغاء الرحلة</span>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmArrivalId)}
        onOpenChange={(open) => {
          if (!open) setConfirmArrivalId(null);
        }}
        title="تأكيد الوصول وتحديث مواقع الملابس"
        description="سيتم نقل القطع الموضبة في الحقيبة إلى وجهتك الجديدة وتحديث موقعك الحالي."
        confirmLabel="تأكيد الوصول"
        isLoading={confirmArrival.isPending}
        onConfirm={async () => {
          if (!confirmArrivalId) return;
          await confirmArrival.mutateAsync(confirmArrivalId);
          setConfirmArrivalId(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(cancelTripId)}
        onOpenChange={(open) => {
          if (!open) setCancelTripId(null);
        }}
        title="إلغاء الرحلة"
        description="سيتم إلغاء هذه الرحلة وإرجاع جميع القطع إلى مواقعها السابقة."
        confirmLabel="إلغاء الرحلة"
        variant="destructive"
        isLoading={cancelSession.isPending}
        onConfirm={async () => {
          if (!cancelTripId) return;
          await cancelSession.mutateAsync(cancelTripId);
          setCancelTripId(null);
        }}
      />
    </div>
  );
}
