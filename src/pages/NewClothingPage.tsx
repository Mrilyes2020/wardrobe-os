import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Camera, Loader2, Upload } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useCreateClothingItem } from "@/hooks/useWardrobe";
import {
  CATEGORIES,
  COLOR_PALETTE as COLORS,
  ITEM_TYPES,
  CLOTHING_LOCATIONS as LOCATIONS,
  RECOMMENDED_MAX_WEARS,
  SEASONS,
  CLOTHING_STATUSES as STATUSES,
} from "@/lib/constants";
import { validateImageFile } from "@/lib/image-compression";
import type {
  Category,
  ClothingLocation,
  ClothingStatus,
  ItemType,
  Season,
} from "@/types/wardrobe";
import { toast } from "sonner";

export default function NewClothingPage() {
  const navigate = useNavigate();
  const createItem = useCreateClothingItem();

  const [name, setName] = useState("");
  const [itemType, setItemType] = useState<ItemType>("top");
  const [categories, setCategories] = useState<Category[]>(["university"]);
  const [color, setColor] = useState("black");
  const [season, setSeason] = useState<Season>("all_seasons");
  const [location, setLocation] = useState<ClothingLocation>("dorm");
  const [status, setStatus] = useState<ClothingStatus>("clean");
  const [maxWears, setMaxWears] = useState<number>(
    RECOMMENDED_MAX_WEARS.top
  );
  const [isFavorite, setIsFavorite] = useState(false);
  const [notes, setNotes] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleTypeChange = (nextType: ItemType) => {
    setItemType(nextType);
    setMaxWears(RECOMMENDED_MAX_WEARS[nextType] ?? 2);
  };

  const toggleCategory = (cat: Category) => {
    setCategories((prev) =>
      prev.includes(cat)
        ? prev.length > 1
          ? prev.filter((c) => c !== cat)
          : prev
        : [...prev, cat]
    );
  };

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const validation = validateImageFile(file);
    if (!validation.valid) {
      toast.error(validation.error || "صيغة الصورة غير مدعومة.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.error("يرجى إدخال اسم القطعة.");
      return;
    }

    const created = await createItem.mutateAsync({
      name: name.trim(),
      item_type: itemType,
      category: categories[0],
      categories,
      color,
      season,
      location,
      status,
      max_wears: Math.max(1, maxWears),
      is_favorite: isFavorite,
      notes: notes.trim() || null,
      imageFile,
    });

    navigate(`/wardrobe/${created.id}`, { replace: true });
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          aria-label="رجوع"
        >
          <ArrowRight className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">إضافة قطعة جديدة</h1>
          <p className="text-sm text-muted-foreground">
            صوّر القطعة وحدد مكانها وعدد مرات اللبس المناسبة قبل الغسيل.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">صورة القطعة</CardTitle>
            <CardDescription>
              يتم ضغط الصورة تلقائياً وحفظها في مجلدك الخاص المحمي.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {previewUrl ? (
              <div className="relative rounded-2xl overflow-hidden border bg-muted h-60">
                <img
                  src={previewUrl}
                  alt="معاينة الصورة"
                  className="h-full w-full object-contain"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="absolute top-2 end-2"
                  onClick={() => {
                    URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                    setImageFile(null);
                  }}
                >
                  إزالة الصورة
                </Button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-muted/30 p-8 cursor-pointer hover:bg-muted/50 transition-colors">
                <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                  <Camera className="h-6 w-6" />
                </div>
                <span className="text-sm font-medium">
                  اضغط لالتقاط صورة أو اختيارها من الهاتف
                </span>
                <span className="text-xs text-muted-foreground">
                  JPEG, PNG, WebP (حتى 5 ميجابايت)
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">اسم القطعة *</Label>
              <Input
                id="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: تيشيرت أسود للجامعة، سروال جينز أزرق..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>نوع القطعة</Label>
                <Select
                  value={itemType}
                  onValueChange={(v) => handleTypeChange(v as ItemType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ITEM_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.emoji} {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="maxWears">الحد الأقصى للبس قبل الغسيل</Label>
                <Input
                  id="maxWears"
                  type="number"
                  min={1}
                  max={30}
                  value={maxWears}
                  onChange={(e) =>
                    setMaxWears(Math.max(1, Number(e.target.value) || 1))
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>المناسبات (يمكن اختيار أكثر من مناسبة)</Label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => {
                  const active = categories.includes(cat.value);
                  return (
                    <Badge
                      key={cat.value}
                      variant={active ? "default" : "outline"}
                      className="cursor-pointer py-1.5 px-3 text-xs select-none"
                      onClick={() => toggleCategory(cat.value)}
                    >
                      {cat.emoji} {cat.label}
                    </Badge>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

              <div className="space-y-2">
                <Label>الموقع الحالي</Label>
                <Select
                  value={location}
                  onValueChange={(v) => setLocation(v as ClothingLocation)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOCATIONS.map((loc) => (
                      <SelectItem key={loc.value} value={loc.value}>
                        {loc.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>الحالة الحالية</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as ClothingStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((st) => (
                      <SelectItem key={st.value} value={st.value}>
                        {st.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border p-3">
              <div>
                <Label htmlFor="favorite">إضافة إلى المفضلة</Label>
                <p className="text-xs text-muted-foreground">
                  تعطيها أولوية أعلى في اقتراحات الأطقم
                </p>
              </div>
              <Switch
                id="favorite"
                checked={isFavorite}
                onCheckedChange={setIsFavorite}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">ملاحظات إضافية</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: يحتاج كي قبل اللبس، أو مريح جداً للرياضة..."
                rows={3}
              />
            </div>

            <Button
              type="submit"
              className="w-full gap-2"
              disabled={createItem.isPending}
            >
              {createItem.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>جاري الحفظ...</span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  <span>حفظ القطعة في الخزانة</span>
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
