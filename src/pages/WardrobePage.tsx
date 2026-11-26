import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  CheckSquare,
  Edit3,
  Heart,
  MapPin,
  Plus,
  Search,
  Shirt,
  Sparkles,
  X,
} from "lucide-react";
import { ClothingImage } from "@/components/common/ClothingImage";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import { WearProgressBar } from "@/components/common/WearProgressBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useBulkUpdateClothes,
  useClothes,
  useUpdateClothingItem,
  useWearClothingItem,
} from "@/hooks/useWardrobe";
import {
  CATEGORIES,
  COLOR_PALETTE as COLORS,
  ITEM_TYPES,
  CLOTHING_LOCATIONS as LOCATIONS,
  LOCATION_MAP,
  SEASONS,
  CLOTHING_STATUSES as STATUSES,
} from "@/lib/constants";
import type {
  Category,
  ClothingLocation,
  ClothingStatus,
  ItemType,
  Season,
} from "@/types/wardrobe";

export default function WardrobePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState<ClothingLocation | "all">(
    (searchParams.get("location") as ClothingLocation) || "all"
  );
  const [statusFilter, setStatusFilter] = useState<ClothingStatus | "all">(
    (searchParams.get("status") as ClothingStatus) || "all"
  );
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [typeFilter, setTypeFilter] = useState<ItemType | "all">("all");
  const [colorFilter, setColorFilter] = useState<string>("all");
  const [seasonFilter, setSeasonFilter] = useState<Season | "all">("all");
  const [favoriteOnly, setFavoriteOnly] = useState(false);

  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: clothes = [], isLoading } = useClothes({
    search: search.trim() || undefined,
    location: locationFilter,
    status: statusFilter,
    category: categoryFilter,
    itemType: typeFilter,
    color: colorFilter,
    season: seasonFilter,
    favoriteOnly,
  });

  const wearItem = useWearClothingItem();
  const updateItem = useUpdateClothingItem();
  const bulkUpdate = useBulkUpdateClothes();

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetFilters = () => {
    setSearch("");
    setLocationFilter("all");
    setStatusFilter("all");
    setCategoryFilter("all");
    setTypeFilter("all");
    setColorFilter("all");
    setSeasonFilter("all");
    setFavoriteOnly(false);
  };

  const handleBulkLocation = async (nextLocation: ClothingLocation) => {
    if (selectedIds.length === 0) return;
    await bulkUpdate.mutateAsync({
      ids: selectedIds,
      updates: { location: nextLocation },
    });
    setSelectedIds([]);
    setBulkMode(false);
  };

  const handleBulkStatus = async (nextStatus: ClothingStatus) => {
    if (selectedIds.length === 0) return;
    await bulkUpdate.mutateAsync({
      ids: selectedIds,
      updates: { status: nextStatus },
    });
    setSelectedIds([]);
    setBulkMode(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">جميع الملابس</h1>
          <p className="text-sm text-muted-foreground">
            {clothes.length} قطعة مطابقة للتصفية الحالية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={bulkMode ? "secondary" : "outline"}
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setBulkMode((prev) => !prev);
              setSelectedIds([]);
            }}
          >
            <CheckSquare className="h-4 w-4" />
            <span>{bulkMode ? "إلغاء التحديد" : "تحديد متعدد"}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => navigate("/wardrobe/new")}
          >
            <Plus className="h-4 w-4" />
            <span>إضافة قطعة</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث باسم القطعة أو الملاحظات..."
                className="ps-9"
              />
            </div>
            <Button
              type="button"
              variant={favoriteOnly ? "default" : "outline"}
              size="sm"
              className="gap-1.5 h-10"
              onClick={() => setFavoriteOnly((prev) => !prev)}
            >
              <Heart className="h-4 w-4" />
              <span>المفضلة فقط</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-10 gap-1"
              onClick={resetFilters}
            >
              <X className="h-4 w-4" />
              <span>مسح الفلاتر</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <Select
              value={locationFilter}
              onValueChange={(v) =>
                setLocationFilter(v as ClothingLocation | "all")
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="الموقع" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل المواقع</SelectItem>
                {LOCATIONS.map((loc) => (
                  <SelectItem key={loc.value} value={loc.value}>
                    {loc.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as ClothingStatus | "all")}
            >
              <SelectTrigger>
                <SelectValue placeholder="الحالة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الحالات</SelectItem>
                {STATUSES.map((st) => (
                  <SelectItem key={st.value} value={st.value}>
                    {st.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={categoryFilter}
              onValueChange={(v) => setCategoryFilter(v as Category | "all")}
            >
              <SelectTrigger>
                <SelectValue placeholder="المناسبة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل المناسبات</SelectItem>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={typeFilter}
              onValueChange={(v) => setTypeFilter(v as ItemType | "all")}
            >
              <SelectTrigger>
                <SelectValue placeholder="النوع" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الأنواع</SelectItem>
                {ITEM_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={colorFilter} onValueChange={setColorFilter}>
              <SelectTrigger>
                <SelectValue placeholder="اللون" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الألوان</SelectItem>
                {COLORS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={seasonFilter}
              onValueChange={(v) => setSeasonFilter(v as Season | "all")}
            >
              <SelectTrigger>
                <SelectValue placeholder="الموسم" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الفصول</SelectItem>
                {SEASONS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Toolbar */}
      {bulkMode && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">
              تم تحديد {selectedIds.length} قطعة
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectedIds.length === 0 || bulkUpdate.isPending}
                onClick={() => handleBulkLocation("dorm")}
              >
                نقل للإقامة
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectedIds.length === 0 || bulkUpdate.isPending}
                onClick={() => handleBulkLocation("home")}
              >
                نقل للمنزل
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectedIds.length === 0 || bulkUpdate.isPending}
                onClick={() => handleBulkStatus("clean")}
              >
                تعيين نظيفة
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectedIds.length === 0 || bulkUpdate.isPending}
                onClick={() => handleBulkStatus("dirty")}
              >
                تعيين متسخة
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Clothes Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : clothes.length === 0 ? (
        <EmptyState
          icon={Shirt}
          title="لا توجد قطع مطابقة"
          description="جرّب تغيير الفلاتر أو أضف قطعة جديدة إلى خزانتك."
          actionLabel="إضافة قطعة جديدة"
          onAction={() => navigate("/wardrobe/new")}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {clothes.map((item) => {
            const isSelected = selectedSet.has(item.id);
            const locationMeta = LOCATION_MAP[item.location];

            return (
              <Card
                key={item.id}
                className={
                  isSelected ? "ring-2 ring-primary transition-all" : "transition-all"
                }
              >
                <CardContent className="p-3.5 space-y-3">
                  <div className="relative">
                    <Link to={`/wardrobe/${item.id}`}>
                      <ClothingImage
                        imagePath={item.image_path}
                        imageUrl={item.image_url}
                        alt={item.name}
                        itemType={item.item_type}
                        color={item.color}
                        size="lg"
                        className="h-44"
                      />
                    </Link>

                    {bulkMode && (
                      <div className="absolute top-2 start-2 rounded-lg bg-background/90 p-1 shadow-xs">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelect(item.id)}
                          aria-label={`تحديد ${item.name}`}
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        updateItem.mutate({
                          id: item.id,
                          updates: { is_favorite: !item.is_favorite },
                        })
                      }
                      aria-label="تبديل المفضلة"
                      className="absolute top-2 end-2 h-8 w-8 rounded-full bg-background/90 flex items-center justify-center shadow-xs hover:scale-105 transition-transform"
                    >
                      <Heart
                        className={
                          item.is_favorite
                            ? "h-4 w-4 fill-red-500 text-red-500"
                            : "h-4 w-4 text-muted-foreground"
                        }
                      />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/wardrobe/${item.id}`}
                        className="text-base font-bold leading-snug hover:underline line-clamp-1"
                      >
                        {item.name}
                      </Link>
                      <StatusBadge item={item} />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <Badge variant="outline" className="gap-1 font-normal">
                        <MapPin className="h-3 w-3" />
                        {locationMeta?.shortLabel ?? item.location}
                      </Badge>
                    </div>
                  </div>

                  <WearProgressBar
                    wearCount={item.wear_count}
                    maxWears={item.max_wears}
                  />

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        item.status === "wearing" || wearItem.isPending
                      }
                      onClick={() =>
                        wearItem.mutate({ clothingId: item.id, force: true })
                      }
                      className="gap-1 text-xs"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>ارتداء</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={updateItem.isPending}
                      onClick={() =>
                        updateItem.mutate({
                          id: item.id,
                          updates: {
                            status: item.status === "dirty" ? "clean" : "dirty",
                          },
                        })
                      }
                      className="text-xs"
                    >
                      {item.status === "dirty" ? "نظيفة" : "متسخة"}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate(`/wardrobe/${item.id}`)}
                      className="gap-1 text-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>تفاصيل</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
