import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  RefreshCw,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ClothingImage } from "@/components/common/ClothingImage";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  useCreateOutfit,
  useDeleteOutfit,
  useOutfits,
  useToggleOutfitFavorite,
} from "@/hooks/useOutfits";
import { useUserSettings } from "@/hooks/useSettings";
import { useClothes, useWearOutfit } from "@/hooks/useWardrobe";
import { useCityWeather } from "@/hooks/useWeather";
import {
  CATEGORIES,
  DEFAULT_HOME_CITY,
  DEFAULT_UNIVERSITY_CITY,
  ITEM_TYPE_MAP,
  TRAVEL_LOCATION_LABELS,
} from "@/lib/constants";
import { recommendOutfit, type OutfitSlotKey } from "@/lib/outfit-engine";
import type { ClothingItem, ItemType, Occasion } from "@/types/wardrobe";
import { toast } from "sonner";

export default function OutfitsPage() {
  const navigate = useNavigate();
  const { data: settings } = useUserSettings();
  const { data: clothes = [] } = useClothes();
  const { data: savedOutfits = [] } = useOutfits();
  const wearOutfit = useWearOutfit();
  const createOutfit = useCreateOutfit();
  const toggleFavorite = useToggleOutfitFavorite();
  const deleteOutfit = useDeleteOutfit();

  const currentLocation = settings?.current_location ?? "dorm";
  const cityName =
    currentLocation === "home"
      ? settings?.home_city || DEFAULT_HOME_CITY
      : settings?.university_city || DEFAULT_UNIVERSITY_CITY;
  const { data: weather } = useCityWeather(cityName);

  const [selectedOccasion, setSelectedOccasion] = useState<Occasion | null>(
    null
  );
  const [excludeIds, setExcludeIds] = useState<string[]>([]);
  const [lockedItems, setLockedItems] = useState<
    Partial<Record<ItemType, ClothingItem>>
  >({});
  const [includeOverLimit, setIncludeOverLimit] = useState(false);
  const [outfitName, setOutfitName] = useState("");
  const [showDetails, setShowDetails] = useState(false);

  const recommendation = useMemo(() => {
    if (!selectedOccasion) return null;
    return recommendOutfit({
      items: clothes,
      occasion: selectedOccasion,
      currentLocation,
      weather,
      favoriteOutfits: savedOutfits.filter((o) => o.is_favorite),
      excludeItemIds: excludeIds,
      lockedItems,
      includeOverLimit,
    });
  }, [
    selectedOccasion,
    clothes,
    currentLocation,
    weather,
    savedOutfits,
    excludeIds,
    lockedItems,
    includeOverLimit,
  ]);

  const handleSelectOccasion = (occ: Occasion) => {
    setSelectedOccasion(occ);
    setExcludeIds([]);
    setLockedItems({});
    setIncludeOverLimit(false);
  };

  const handleAnotherSuggestion = () => {
    if (!recommendation) return;
    const nextExcluded = recommendation.orderedItems.map((i) => i.id);
    setLockedItems({});
    setExcludeIds((prev) => Array.from(new Set([...prev, ...nextExcluded])));
  };

  const handleSwapSlot = (slot: OutfitSlotKey, currentItem: ClothingItem) => {
    const nextLocked = { ...lockedItems };
    delete nextLocked[currentItem.item_type];
    setLockedItems(nextLocked);
    setExcludeIds((prev) => Array.from(new Set([...prev, currentItem.id])));
    toast.info(`تم استبدال ${ITEM_TYPE_MAP[slot]?.shortLabel ?? "القطعة"}`);
  };

  const handleWearRecommended = async () => {
    if (!recommendation || recommendation.orderedItems.length === 0) return;
    await wearOutfit.mutateAsync({
      clothingIds: recommendation.orderedItems.map((i) => i.id),
      occasion: selectedOccasion,
      outfitId: recommendation.matchedFavoriteOutfitId ?? null,
      force: includeOverLimit,
    });
    navigate("/wearing");
  };

  const handleSaveFavorite = async () => {
    if (
      !recommendation ||
      recommendation.orderedItems.length === 0 ||
      !selectedOccasion
    ) {
      return;
    }
    const occLabel =
      CATEGORIES.find((c) => c.value === selectedOccasion)?.label ??
      selectedOccasion;
    await createOutfit.mutateAsync({
      name: outfitName.trim() || `طقم ${occLabel}`,
      occasion: selectedOccasion,
      clothingIds: recommendation.orderedItems.map((i) => i.id),
      isFavorite: true,
    });
    setOutfitName("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">اقتراح الأطقم الذكي</h1>
        <p className="text-sm text-muted-foreground">
          اقتراحات محلية مبنية على ملابسك النظيفة في{" "}
          {TRAVEL_LOCATION_LABELS[currentLocation]}
          {weather ? ` • ${Math.round(weather.temperatureC)}° ${weather.conditionAr}` : ""}
        </p>
      </div>

      {/* Occasion Selector */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">وين رايح اليوم؟</CardTitle>
          <CardDescription>
            اختر المناسبة ليقترح لك النظام أفضل طقم متوافق.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {CATEGORIES.map((cat) => {
            const active = selectedOccasion === cat.value;
            return (
              <Button
                key={cat.value}
                type="button"
                variant={active ? "default" : "outline"}
                className="h-auto py-3 flex-col gap-1 rounded-xl"
                onClick={() => handleSelectOccasion(cat.value)}
              >
                <span className="text-xl">{cat.emoji}</span>
                <span className="text-xs font-semibold">{cat.label}</span>
              </Button>
            );
          })}
        </CardContent>
      </Card>

      {/* Recommendation Output */}
      {selectedOccasion && recommendation && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>الطقم المقترح</span>
              </CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                التقييم: {Math.round(recommendation.score)}
              </Badge>
            </div>
            <CardDescription>{recommendation.explanationAr}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {recommendation.weatherNoteAr && (
              <div className="rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                {recommendation.weatherNoteAr}
              </div>
            )}

            {recommendation.overLimitWarnings.length > 0 && (
              <div className="rounded-xl border border-status-warning/40 bg-status-warning-bg/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-status-warning shrink-0" />
                  <span>
                    بعض القطع تجاوزت حد اللبس الموصى به (
                    {recommendation.overLimitWarnings
                      .map((w) => w.name)
                      .join("، ")}
                    ).
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setIncludeOverLimit((prev) => !prev)}
                >
                  {includeOverLimit ? "استبعاد المتجاوزة" : "السماح بالمتجاوزة"}
                </Button>
              </div>
            )}

            {recommendation.missingParts.length > 0 && (
              <div className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
                ينقصك في هذا الموقع:{" "}
                {recommendation.missingParts
                  .map((p) => ITEM_TYPE_MAP[p]?.label ?? p)
                  .join("، ")}
              </div>
            )}

            {recommendation.orderedItems.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="لا توجد قطع كافية لاقتراح طقم"
                description="جرّب السماح بالقطع المتجاوزة أو أعد ضبط الاقتراح أو أضف قطعاً نظيفة."
                actionLabel="إعادة ضبط الاقتراح"
                onAction={() => handleSelectOccasion(selectedOccasion)}
              />
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(
                    Object.entries(recommendation.items) as Array<
                      [OutfitSlotKey, ClothingItem]
                    >
                  ).map(([slot, item]) => (
                    <div
                      key={item.id}
                      className="rounded-xl border p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" className="text-[11px]">
                            {ITEM_TYPE_MAP[item.item_type]?.label ?? slot}
                          </Badge>
                          <StatusBadge item={item} />
                        </div>
                        <Link to={`/wardrobe/${item.id}`}>
                          <ClothingImage
                            imagePath={item.image_path}
                            imageUrl={item.image_url}
                            alt={item.name}
                            itemType={item.item_type}
                            color={item.color}
                            size="lg"
                            className="h-36"
                          />
                        </Link>
                        <div className="text-sm font-bold truncate">
                          {item.name}
                        </div>
                        {showDetails && (
                          <div className="text-xs text-muted-foreground space-y-0.5">
                            <div>
                              اللبس: {item.wear_count}/{item.max_wears}
                            </div>
                            <div>إجمالي اللبس: {item.total_wears}</div>
                          </div>
                        )}
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="w-full gap-1.5 text-xs"
                        onClick={() => handleSwapSlot(slot, item)}
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                        <span>تغيير هذه القطعة</span>
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    value={outfitName}
                    onChange={(e) => setOutfitName(e.target.value)}
                    placeholder="اسم اختياري لحفظ الطقم في المفضلة..."
                    className="sm:max-w-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      className="gap-1.5"
                      disabled={wearOutfit.isPending}
                      onClick={handleWearRecommended}
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>سألبس هذا الطقم</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-1.5"
                      onClick={handleAnotherSuggestion}
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>اقتراح آخر</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-1.5"
                      disabled={createOutfit.isPending}
                      onClick={handleSaveFavorite}
                    >
                      <Bookmark className="h-4 w-4" />
                      <span>حفظ في المفضلة</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setShowDetails((p) => !p)}
                    >
                      {showDetails ? "إخفاء التفاصيل" : "عرض التفاصيل"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setSelectedOccasion(null)}
                      className="gap-1"
                    >
                      <ArrowRight className="h-4 w-4" />
                      <span>رجوع</span>
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Saved Outfits */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">الأطقم المحفوظة ({savedOutfits.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {savedOutfits.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              لم تحفظ أي أطقم بعد.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {savedOutfits.map((outfit) => (
                <div
                  key={outfit.id}
                  className="rounded-xl border p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm">{outfit.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {CATEGORIES.find((c) => c.value === outfit.occasion)
                          ?.label ?? outfit.occasion}{" "}
                        • {outfit.items.length} قطع
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          toggleFavorite.mutate({
                            id: outfit.id,
                            isFavorite: !outfit.is_favorite,
                          })
                        }
                        aria-label="المفضلة"
                      >
                        <Bookmark
                          className={
                            outfit.is_favorite
                              ? "h-4 w-4 fill-primary text-primary"
                              : "h-4 w-4"
                          }
                        />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => deleteOutfit.mutate(outfit.id)}
                        aria-label="حذف الطقم"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {outfit.items.map((item) => (
                      <Badge key={item.id} variant="secondary">
                        {item.name}
                      </Badge>
                    ))}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    disabled={outfit.items.length === 0 || wearOutfit.isPending}
                    onClick={() =>
                      wearOutfit.mutate({
                        clothingIds: outfit.items.map((i) => i.id),
                        occasion: outfit.occasion,
                        outfitId: outfit.id,
                        force: true,
                      })
                    }
                  >
                    ارتداء هذا الطقم
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
