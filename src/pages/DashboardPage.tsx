import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CloudRain,
  Compass,
  Home,
  Luggage,
  MapPin,
  Plus,
  Shirt,
  Sparkles,
  Thermometer,
  UserCheck,
  WashingMachine,
  CheckCircle2,
} from "lucide-react";
import { ClothingImage } from "@/components/common/ClothingImage";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import { WearProgressBar } from "@/components/common/WearProgressBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useActivityLogs } from "@/hooks/useHistory";
import { useOutfits } from "@/hooks/useOutfits";
import { useUserSettings } from "@/hooks/useSettings";
import { useTravelSessions } from "@/hooks/useTravel";
import {
  useClothes,
  useRemoveWornItem,
  useWardrobeSummary,
} from "@/hooks/useWardrobe";
import { useCityWeather } from "@/hooks/useWeather";
import {
  DEFAULT_HOME_CITY,
  DEFAULT_UNIVERSITY_CITY,
  TRAVEL_LOCATION_LABELS,
} from "@/lib/constants";
import { recommendOutfit } from "@/lib/outfit-engine";
import {
  formatArabicDate,
  formatRelativeTimeArabic,
  isItemNeedsWashSoon,
} from "@/lib/utils";

function getTimeGreetingAr(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "صباح الخير! واش راك حاب تلبس اليوم؟";
  if (hour < 18) return "مساء النور! خزانتك جاهزة ليومك.";
  return "مساء الخير! لا تنسَ تحديث حالة ملابسك.";
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { data: settings } = useUserSettings();
  const { data: summary, isLoading: summaryLoading } = useWardrobeSummary();
  const { data: clothes = [], isLoading: clothesLoading } = useClothes();
  const { data: outfits = [] } = useOutfits();
  const { data: travelSessions = [] } = useTravelSessions();
  const { data: activityLogs = [] } = useActivityLogs({ limit: 6 });
  const removeWornItem = useRemoveWornItem();

  const currentLocation = settings?.current_location ?? "dorm";
  const cityName =
    currentLocation === "home"
      ? settings?.home_city || DEFAULT_HOME_CITY
      : settings?.university_city || DEFAULT_UNIVERSITY_CITY;

  const { data: weather } = useCityWeather(cityName);

  const wearingItems = useMemo(
    () => clothes.filter((item) => item.status === "wearing"),
    [clothes]
  );

  const nearWashItems = useMemo(
    () =>
      clothes
        .filter((item) => item.status === "clean" && isItemNeedsWashSoon(item))
        .slice(0, 5),
    [clothes]
  );

  const suggestedToday = useMemo(() => {
    if (clothes.length === 0) return null;
    return recommendOutfit({
      items: clothes,
      occasion: currentLocation === "dorm" ? "university" : "casual",
      currentLocation,
      weather,
      favoriteOutfits: outfits.filter((o) => o.is_favorite),
    });
  }, [clothes, currentLocation, weather, outfits]);

  const activeTrip = useMemo(
    () =>
      travelSessions.find(
        (s) => s.status === "planning" || s.status === "packed"
      ) ?? null,
    [travelSessions]
  );

  const todayFormatted = useMemo(() => formatArabicDate(new Date()), []);

  const statsCards = [
    {
      label: "نظيفة في الإقامة",
      value: summary?.clean_at_dorm ?? 0,
      icon: Sparkles,
      tone: "text-status-clean bg-status-clean-bg/60",
      to: "/wardrobe?location=dorm&status=clean",
    },
    {
      label: "متسخة في الإقامة",
      value: summary?.by_status?.dirty ?? 0,
      icon: AlertCircle,
      tone: "text-status-dirty bg-status-dirty-bg/60",
      to: "/wardrobe?location=dorm&status=dirty",
    },
    {
      label: "في حقيبة الغسيل",
      value: summary?.by_location?.laundry_bag ?? 0,
      icon: WashingMachine,
      tone: "text-status-warning bg-status-warning-bg/60",
      to: "/laundry",
    },
    {
      label: "مخزنة في المنزل",
      value: summary?.by_location?.home ?? 0,
      icon: Home,
      tone: "text-status-home bg-status-home-bg/60",
      to: "/wardrobe?location=home",
    },
  ];

  const quickActions = [
    { label: "اقتراح طقم", icon: Sparkles, to: "/outfits" },
    { label: "إضافة ملابس", icon: Plus, to: "/wardrobe/new" },
    { label: "تسجيل خلع الملابس", icon: UserCheck, to: "/wearing" },
    { label: "تجهيز حقيبة الغسيل", icon: WashingMachine, to: "/laundry" },
    { label: "تسجيل انتهاء الغسيل", icon: CheckCircle2, to: "/laundry" },
    { label: "تجهيز حقيبة السفر", icon: Luggage, to: "/travel" },
    { label: "تأكيد الوصول", icon: Compass, to: "/travel" },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting & Weather Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {getTimeGreetingAr()}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{todayFormatted}</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1 font-medium text-foreground">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              {TRAVEL_LOCATION_LABELS[currentLocation]}
            </span>
          </div>
        </div>

        {weather && (
          <Card className="sm:min-w-[240px]">
            <CardContent className="p-3 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs text-muted-foreground">
                  طقس {weather.cityAr}
                </div>
                <div className="text-sm font-semibold">{weather.conditionAr}</div>
                <div className="text-[11px] text-muted-foreground">
                  {weather.clothingAdviceAr}
                </div>
              </div>
              <div className="flex flex-col items-end">
                <span className="inline-flex items-center gap-1 text-lg font-bold tabular-nums">
                  <Thermometer className="h-4 w-4 text-status-warning" />
                  {Math.round(weather.temperatureC)}°
                </span>
                {weather.precipitationProb > 20 && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-status-home">
                    <CloudRain className="h-3 w-3" />
                    {weather.precipitationProb}%
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {summaryLoading
          ? Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-24 rounded-2xl" />
            ))
          : statsCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link key={card.label} to={card.to}>
                  <Card className="h-full transition-shadow hover:shadow-md">
                    <CardContent className="p-4 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {card.label}
                        </span>
                        <span
                          className={`h-8 w-8 rounded-xl flex items-center justify-center ${card.tone}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="text-2xl font-bold tabular-nums">
                        {card.value}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">إجراءات سريعة</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.label}
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-xl"
                onClick={() => navigate(action.to)}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{action.label}</span>
              </Button>
            );
          })}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Currently Wearing */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">الملابس التي أرتديها الآن</CardTitle>
              <CardDescription>
                {wearingItems.length > 0
                  ? `${wearingItems.length} قطعة قيد الارتداء حالياً`
                  : "لا توجد قطع مسجلة كملبوسة حالياً"}
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate("/wearing")}
            >
              إدارة
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {clothesLoading ? (
              <Skeleton className="h-24 w-full rounded-xl" />
            ) : wearingItems.length === 0 ? (
              <EmptyState
                icon={Shirt}
                title="لم تسجل أي لبس الآن"
                description="يمكنك اقتراح طقم اليوم أو اختيار قطعة من خزانتك."
                actionLabel="اقتراح طقم"
                onAction={() => navigate("/outfits")}
              />
            ) : (
              wearingItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border p-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ClothingImage
                      imagePath={item.image_path}
                      imageUrl={item.image_url}
                      alt={item.name}
                      itemType={item.item_type}
                      color={item.color}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <Link
                        to={`/wardrobe/${item.id}`}
                        className="text-sm font-semibold truncate block hover:underline"
                      >
                        {item.name}
                      </Link>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <StatusBadge item={item} />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={removeWornItem.isPending}
                      onClick={() =>
                        removeWornItem.mutate({
                          clothingId: item.id,
                          finalStatus: "clean",
                        })
                      }
                    >
                      نظيفة
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={removeWornItem.isPending}
                      onClick={() =>
                        removeWornItem.mutate({
                          clothingId: item.id,
                          finalStatus: "dirty",
                        })
                      }
                    >
                      متسخة
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Suggested Outfit for Today */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">الطقم المقترح لليوم</CardTitle>
              <CardDescription>
                اقتراح محلي ذكي حسب موقعك وحالة الطقس
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate("/outfits")}
            >
              تخصيص
            </Button>
          </CardHeader>
          <CardContent>
            {suggestedToday && suggestedToday.orderedItems.length > 0 ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {suggestedToday.orderedItems.map((item) => (
                    <Link
                      key={item.id}
                      to={`/wardrobe/${item.id}`}
                      className="rounded-xl border p-2 flex flex-col gap-2 hover:bg-muted/40 transition-colors"
                    >
                      <ClothingImage
                        imagePath={item.image_path}
                        imageUrl={item.image_url}
                        alt={item.name}
                        itemType={item.item_type}
                        color={item.color}
                        size="lg"
                        className="h-24"
                      />
                      <span className="text-xs font-semibold truncate">
                        {item.name}
                      </span>
                    </Link>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {suggestedToday.explanationAr}
                </p>
                <Button
                  type="button"
                  className="w-full gap-2"
                  onClick={() => navigate("/outfits")}
                >
                  <Sparkles className="h-4 w-4" />
                  <span>فتح محرك الأطقم</span>
                </Button>
              </div>
            ) : (
              <EmptyState
                icon={Sparkles}
                title="لا يوجد طقم مكتمل حالياً"
                description="أضف قطعاً نظيفة في موقعك الحالي ليتم اقتراح أطقم مناسبة."
                actionLabel="إضافة قطعة"
                onAction={() => navigate("/wardrobe/new")}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Near Wash Soon + Upcoming Trip + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">اقترب موعد غسلها</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {nearWashItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                جميع القطع النظيفة في حالة ممتازة.
              </p>
            ) : (
              nearWashItems.map((item) => (
                <Link
                  key={item.id}
                  to={`/wardrobe/${item.id}`}
                  className="block rounded-xl border p-2.5 hover:bg-muted/40 transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">
                      {item.name}
                    </span>
                    <StatusBadge item={item} />
                  </div>
                  <WearProgressBar
                    wearCount={item.wear_count}
                    maxWears={item.max_wears}
                    compact
                  />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base">الرحلة القادمة</CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate("/travel")}
            >
              السفر
            </Button>
          </CardHeader>
          <CardContent>
            {activeTrip ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Badge variant="home">
                    {TRAVEL_LOCATION_LABELS[activeTrip.origin]} ←{" "}
                    {TRAVEL_LOCATION_LABELS[activeTrip.destination]}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {activeTrip.items.length} قطعة
                  </span>
                </div>
                {activeTrip.planned_date && (
                  <p className="text-xs text-muted-foreground">
                    التاريخ المخطط: {formatArabicDate(activeTrip.planned_date)}
                  </p>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  onClick={() => navigate("/travel")}
                >
                  متابعة تجهيز الحقيبة
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  لا توجد رحلة مجدولة حالياً بين بومرداس وبوسعادة.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full gap-2"
                  onClick={() => navigate("/travel")}
                >
                  <Luggage className="h-4 w-4" />
                  <span>التخطيط لرحلة</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base">آخر العمليات</CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate("/history")}
            >
              السجل
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {activityLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                لا توجد عمليات مسجلة بعد.
              </p>
            ) : (
              activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-2 text-xs border-b last:border-b-0 pb-2 last:pb-0"
                >
                  <span className="text-foreground leading-relaxed">
                    {log.summary}
                  </span>
                  <span className="text-muted-foreground shrink-0">
                    {formatRelativeTimeArabic(log.created_at)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
