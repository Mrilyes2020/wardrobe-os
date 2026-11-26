import { useMemo, useState, type FormEvent } from "react";
import { Plus, ShoppingBag, Sparkles, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUserSettings } from "@/hooks/useSettings";
import {
  useCreateShoppingItem,
  useDeleteShoppingItem,
  useShoppingItems,
  useTogglePurchased,
} from "@/hooks/useShopping";
import { useClothes } from "@/hooks/useWardrobe";
import { ITEM_TYPES, SHOPPING_PRIORITY_LABELS } from "@/lib/constants";
import { formatDzdPrice } from "@/lib/utils";
import { suggestShoppingNeeds } from "@/lib/wear-rules";
import type { ItemType, ShoppingPriority } from "@/types/wardrobe";

export default function ShoppingPage() {
  const { data: items = [] } = useShoppingItems();
  const { data: clothes = [] } = useClothes();
  const { data: settings } = useUserSettings();

  const createItem = useCreateShoppingItem();
  const togglePurchased = useTogglePurchased();
  const deleteItem = useDeleteShoppingItem();

  const [name, setName] = useState("");
  const [itemType, setItemType] = useState<ItemType>("top");
  const [priority, setPriority] = useState<ShoppingPriority>("medium");
  const [priceDzd, setPriceDzd] = useState("");
  const [notes, setNotes] = useState("");

  const suggestions = useMemo(
    () =>
      suggestShoppingNeeds(
        clothes,
        settings?.current_location ?? "dorm"
      ),
    [clothes, settings]
  );

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createItem.mutateAsync({
      name: name.trim(),
      item_type: itemType,
      priority,
      estimated_price_dzd: priceDzd ? Number(priceDzd) : null,
      notes: notes.trim() || null,
    });
    setName("");
    setPriceDzd("");
    setNotes("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">قائمة المشتريات</h1>
        <p className="text-sm text-muted-foreground">
          سجّل الملابس التي تحتاج إلى شرائها مستقبلاً مع السعر المتوقع بالدينار الجزائري.
        </p>
      </div>

      {/* Add Form */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">إضافة عنصر جديد</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label>الاسم *</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: حذاء رياضي، سروال جامعة..."
                />
              </div>
              <div className="space-y-1.5">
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
              <div className="space-y-1.5">
                <Label>الأولوية</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as ShoppingPriority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      Object.entries(SHOPPING_PRIORITY_LABELS) as Array<
                        [ShoppingPriority, { label: string; badgeClass: string }]
                      >
                    ).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>السعر المتوقع (دج)</Label>
                <Input
                  type="number"
                  min={0}
                  value={priceDzd}
                  onChange={(e) => setPriceDzd(e.target.value)}
                  placeholder="3500"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظات (اختياري)..."
                className="flex-1"
              />
              <Button
                type="submit"
                disabled={createItem.isPending}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة للقائمة</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Smart Suggestions */}
      {suggestions.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-status-warning" />
              <span>اقتراحات ذكية للنقص</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {suggestions.map((sug) => (
              <Button
                key={sug.key}
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() =>
                  createItem.mutate({
                    name: sug.suggestedNameAr,
                    item_type: sug.itemType,
                    priority: sug.priority,
                    notes: sug.reasonAr,
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{sug.suggestedNameAr}</span>
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Shopping Items */}
      {items.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="قائمة المشتريات فارغة"
          description="أضف الملابس التي تخطط لشرائها لاحقاً."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Checkbox
                    checked={item.is_purchased}
                    onCheckedChange={(checked) =>
                      togglePurchased.mutate({
                        id: item.id,
                        isPurchased: Boolean(checked),
                      })
                    }
                  />
                  <div className="min-w-0">
                    <div
                      className={
                        item.is_purchased
                          ? "font-semibold text-sm line-through text-muted-foreground"
                          : "font-semibold text-sm"
                      }
                    >
                      {item.name}
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                      {item.estimated_price_dzd != null && (
                        <span>{formatDzdPrice(item.estimated_price_dzd)}</span>
                      )}
                      {item.notes && <span>• {item.notes}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="outline">
                    {SHOPPING_PRIORITY_LABELS[item.priority]?.label ??
                      item.priority}
                  </Badge>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => deleteItem.mutate(item.id)}
                    aria-label="حذف"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
