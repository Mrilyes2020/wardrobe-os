import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  Heart,
  Loader2,
  MapPin,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ClothingImage } from "@/components/common/ClothingImage";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import { WearProgressBar } from "@/components/common/WearProgressBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useWearHistory } from "@/hooks/useHistory";
import {
  useClothingItem,
  useDeleteClothingItem,
  useRemoveWornItem,
  useUpdateClothingItem,
  useWearClothingItem,
} from "@/hooks/useWardrobe";
import {
  CATEGORIES,
  COLOR_PALETTE as COLORS,
  ITEM_TYPES,
  CLOTHING_LOCATIONS as LOCATIONS,
  SEASONS,
  CLOTHING_STATUSES as STATUSES,
} from "@/lib/constants";
import { formatArabicDateTime } from "@/lib/utils";
import type {
  Category,
  ClothingLocation,
  ClothingStatus,
  ItemType,
  Season,
} from "@/types/wardrobe";

export default function ClothingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: item, isLoading } = useClothingItem(id);
  const { data: history = [] } = useWearHistory({ clothingId: id, limit: 10 });
  const updateItem = useUpdateClothingItem();
  const deleteItem = useDeleteClothingItem();
  const wearItem = useWearClothingItem();
  const removeItem = useRemoveWornItem();

  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [name, setName] = useState("");
  const [itemType, setItemType] = useState<ItemType>("top");
  const [categories, setCategories] = useState<Category[]>(["casual"]);
  const [color, setColor] = useState("black");
  const [season, setSeason] = useState<Season>("all_seasons");
  const [location, setLocation] = useState<ClothingLocation>("dorm");
  const [status, setStatus] = useState<ClothingStatus>("clean");
  const [maxWears, setMaxWears] = useState(2);
  const [notes, setNotes] = useState("");

  const startEditing = () => {
    if (!item) return;
    setName(item.name);
    setItemType(item.item_type);
    setCategories(
      item.categories?.length ? item.categories : [item.category]
    );
    setColor(item.color);
    setSeason(item.season);
    setLocation(item.location);
    setStatus(item.status);
    setMaxWears(item.max_wears);
    setNotes(item.notes ?? "");
    setEditing(true);
  };

  const handleSave = async () => {
    if (!item) return;
    await updateItem.mutateAsync({
      id: item.id,
      updates: {
        name: name.trim() || item.name,
        item_type: itemType,
        category: categories[0],
        categories,
        color,
        season,
        location,
        status,
        max_wears: Math.max(1, maxWears),
        notes: notes.trim() || null,
      },
    });
    setEditing(false);
  };

  const handleDelete = async () => {
    if (!item) return;
    await deleteItem.mutateAsync(item.id);
    navigate("/wardrobe", { replace: true });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (!item) {
    return (
      <EmptyState
        title="القطعة غير موجودة"
        description="قد تكون هذه القطعة محذوفة أو غير متاحة."
        actionLabel="العودة إلى الخزانة"
        onAction={() => navigate("/wardrobe")}
      />
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => navigate(-1)}
            aria-label="رجوع"
          >
            <ArrowRight className="h-5 w-5" />
          </Button>
          <h1 className="text-xl sm:text-2xl font-bold truncate">
            {item.name}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() =>
              updateItem.mutate({
                id: item.id,
                updates: { is_favorite: !item.is_favorite },
              })
            }
            aria-label="تبديل المفضلة"
          >
            <Heart
              className={
                item.is_favorite
                  ? "h-4 w-4 fill-red-500 text-red-500"
                  : "h-4 w-4"
              }
            />
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="icon"
            onClick={() => setDeleteOpen(true)}
            aria-label="حذف القطعة"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          <ClothingImage
            imagePath={item.image_path}
            imageUrl={item.image_url}
            alt={item.name}
            itemType={item.item_type}
            color={item.color}
            size="full"
            className="h-72"
          />

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge item={item} />
              <Badge variant="outline" className="gap-1">
                <MapPin className="h-3 w-3" />
                {LOCATIONS.find((l) => l.value === item.location)?.label}
              </Badge>
            </div>

            <WearProgressBar
              wearCount={item.wear_count}
              maxWears={item.max_wears}
            />

            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground rounded-xl border p-3">
              <div>
                <div>إجمالي مرات اللبس</div>
                <div className="text-base font-bold text-foreground tabular-nums">
                  {item.total_wears}
                </div>
              </div>
              <div>
                <div>إجمالي مرات الغسيل</div>
                <div className="text-base font-bold text-foreground tabular-nums">
                  {item.total_washes}
                </div>
              </div>
              <div>
                <div>آخر لبس</div>
                <div className="font-medium text-foreground">
                  {item.last_worn_at
                    ? formatArabicDateTime(item.last_worn_at)
                    : "لم يُسجل"}
                </div>
              </div>
              <div>
                <div>آخر غسيل</div>
                <div className="font-medium text-foreground">
                  {item.last_washed_at
                    ? formatArabicDateTime(item.last_washed_at)
                    : "لم يُسجل"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {item.status === "wearing" ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={removeItem.isPending}
                    onClick={() =>
                      removeItem.mutate({
                        clothingId: item.id,
                        finalStatus: "clean",
                      })
                    }
                  >
                    خلع (نظيفة)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={removeItem.isPending}
                    onClick={() =>
                      removeItem.mutate({
                        clothingId: item.id,
                        finalStatus: "dirty",
                      })
                    }
                  >
                    خلع (متسخة)
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5"
                  disabled={wearItem.isPending}
                  onClick={() =>
                    wearItem.mutate({ clothingId: item.id, force: true })
                  }
                >
                  <Sparkles className="h-4 w-4" />
                  <span>سألبسها الآن</span>
                </Button>
              )}

              {!editing && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={startEditing}
                >
                  تعديل البيانات
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {editing && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">تعديل بيانات القطعة</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>الاسم</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>النوع</Label>
                <Select
                  value={itemType}
                  onValueChange={(v) => setItemType(v as ItemType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ITEM_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>الحد الأقصى للبس</Label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={maxWears}
                  onChange={(e) =>
                    setMaxWears(Math.max(1, Number(e.target.value) || 1))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>الموقع</Label>
                <Select
                  value={location}
                  onValueChange={(v) => setLocation(v as ClothingLocation)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOCATIONS.map((l) => (
                      <SelectItem key={l.value} value={l.value}>
                        {l.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>الحالة</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as ClothingStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>اللون</Label>
                <Select value={color} onValueChange={setColor}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COLORS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>الموسم</Label>
                <Select
                  value={season}
                  onValueChange={(v) => setSeason(v as Season)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SEASONS.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>المناسبات</Label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => {
                  const active = categories.includes(cat.value);
                  return (
                    <Badge
                      key={cat.value}
                      variant={active ? "default" : "outline"}
                      className="cursor-pointer py-1 px-2.5 text-xs"
                      onClick={() =>
                        setCategories((prev) =>
                          prev.includes(cat.value)
                            ? prev.length > 1
                              ? prev.filter((c) => c !== cat.value)
                              : prev
                            : [...prev, cat.value]
                        )
                      }
                    >
                      {cat.label}
                    </Badge>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>ملاحظات</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={handleSave}
                disabled={updateItem.isPending}
                className="gap-1.5"
              >
                {updateItem.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>حفظ التعديلات</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditing(false)}
              >
                إلغاء
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Wear History for Item */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">سجل ارتداء هذه القطعة</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              لم تُسجل أي مرات ارتداء لهذه القطعة بعد.
            </p>
          ) : (
            history.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between text-xs border-b last:border-b-0 pb-2 last:pb-0"
              >
                <span>{formatArabicDateTime(entry.worn_at)}</span>
                <Badge variant="outline">
                  {entry.final_status === "dirty"
                    ? "انتهت متسخة"
                    : entry.final_status === "clean"
                      ? "انتهت نظيفة"
                      : "قيد الارتداء"}
                </Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="حذف القطعة نهائياً"
        description={`هل أنت متأكد من حذف "${item.name}"؟ سيتم حذف صورتها من التخزين أيضاً ولا يمكن التراجع.`}
        confirmLabel="حذف نهائياً"
        variant="destructive"
        isLoading={deleteItem.isPending}
        onConfirm={handleDelete}
      />
    </div>
  );
}
