import { useMemo, useState } from "react";
import { CheckCircle2, Home, Sparkles, WashingMachine } from "lucide-react";
import { ClothingImage } from "@/components/common/ClothingImage";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCreateLaundryBatch,
  useLaundryBatches,
  useUpdateLaundryBatchStage,
} from "@/hooks/useLaundry";
import { useClothes } from "@/hooks/useWardrobe";
import {
  LAUNDRY_BATCH_STATUS_LABELS,
  TRAVEL_LOCATION_LABELS,
} from "@/lib/constants";
import { formatArabicDateTime } from "@/lib/utils";
import type { LaundryStageAction } from "@/types/wardrobe";

export default function LaundryPage() {
  const { data: clothes = [] } = useClothes();
  const { data: batches = [], isLoading } = useLaundryBatches();
  const createBatch = useCreateLaundryBatch();
  const updateStage = useUpdateLaundryBatchStage();

  const [selectedDirtyIds, setSelectedDirtyIds] = useState<string[]>([]);
  const [batchSelectedItems, setBatchSelectedItems] = useState<
    Record<string, string[]>
  >({});
  const [confirmShortcutBatchId, setConfirmShortcutBatchId] = useState<
    string | null
  >(null);

  const dirtyDormItems = useMemo(
    () =>
      clothes.filter(
        (item) =>
          (item.status === "dirty" || item.wear_count >= item.max_wears) &&
          item.location === "dorm"
      ),
    [clothes]
  );

  const toggleDirtyItem = (id: string) => {
    setSelectedDirtyIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateBatch = async () => {
    if (selectedDirtyIds.length === 0) return;
    await createBatch.mutateAsync({ clothingIds: selectedDirtyIds });
    setSelectedDirtyIds([]);
  };

  const toggleBatchItem = (batchId: string, clothingId: string) => {
    setBatchSelectedItems((prev) => {
      const current = prev[batchId] ?? [];
      const next = current.includes(clothingId)
        ? current.filter((x) => x !== clothingId)
        : [...current, clothingId];
      return { ...prev, [batchId]: next };
    });
  };

  const runBatchAction = (
    batchId: string,
    action: LaundryStageAction,
    useSelection = false
  ) => {
    const selected = batchSelectedItems[batchId];
    updateStage.mutate({
      batchId,
      action,
      clothingIds: useSelection && selected?.length ? selected : undefined,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">إدارة الغسيل</h1>
        <p className="text-sm text-muted-foreground">
          تتبع دورة الغسيل من الإقامة الجامعية إلى البيت في بوسعادة والعودة دون خلط الملابس.
        </p>
      </div>

      {/* Pack Dirty Laundry */}
      <Card>
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">تجهيز حقيبة الغسيل</CardTitle>
            <CardDescription>
              الملابس المتسخة أو التي بلغت حد اللبس في الإقامة ({dirtyDormItems.length})
            </CardDescription>
          </div>
          {dirtyDormItems.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setSelectedDirtyIds(
                    selectedDirtyIds.length === dirtyDormItems.length
                      ? []
                      : dirtyDormItems.map((i) => i.id)
                  )
                }
              >
                {selectedDirtyIds.length === dirtyDormItems.length
                  ? "إلغاء تحديد الكل"
                  : "تحديد الكل"}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={selectedDirtyIds.length === 0 || createBatch.isPending}
                onClick={handleCreateBatch}
                className="gap-1.5"
              >
                <WashingMachine className="h-4 w-4" />
                <span>إنشاء دفعة غسيل ({selectedDirtyIds.length})</span>
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {dirtyDormItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              لا توجد ملابس متسخة في الإقامة حالياً.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {dirtyDormItems.map((item) => {
                const checked = selectedDirtyIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border p-2.5 cursor-pointer hover:bg-muted/40"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleDirtyItem(item.id)}
                    />
                    <ClothingImage
                      imagePath={item.image_path}
                      imageUrl={item.image_url}
                      alt={item.name}
                      itemType={item.item_type}
                      color={item.color}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate">
                        {item.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.wear_count}/{item.max_wears} لبسات
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Batches */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold">دفعات الغسيل</h2>

        {isLoading ? (
          <Skeleton className="h-44 w-full rounded-2xl" />
        ) : batches.length === 0 ? (
          <EmptyState
            icon={WashingMachine}
            title="لا توجد دفعات غسيل مسجلة"
            description="حدّد الملابس المتسخة أعلاه لإنشاء أول دفعة غسيل."
          />
        ) : (
          batches.map((batch) => {
            const selectedIds = batchSelectedItems[batch.id] ?? [];
            const isFinished =
              batch.status === "returned" || batch.status === "cancelled";

            return (
              <Card key={batch.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <CardTitle className="text-base">
                        دفعة بتاريخ {formatArabicDateTime(batch.created_at)}
                      </CardTitle>
                      <CardDescription>
                        {batch.items.length} قطعة • الموقع:{" "}
                        {batch.current_location === "home"
                          ? TRAVEL_LOCATION_LABELS.home
                          : batch.current_location === "dorm"
                            ? TRAVEL_LOCATION_LABELS.dorm
                            : "في الطريق"}
                      </CardDescription>
                    </div>
                    <Badge variant={isFinished ? "clean" : "warning"}>
                      {LAUNDRY_BATCH_STATUS_LABELS[batch.status] ?? batch.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {batch.items.map((bi) => {
                      const checked = selectedIds.includes(bi.clothing_id);
                      return (
                        <label
                          key={bi.clothing_id}
                          className="flex items-center gap-2.5 rounded-xl border p-2 text-xs cursor-pointer"
                        >
                          {!isFinished && (
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() =>
                                toggleBatchItem(batch.id, bi.clothing_id)
                              }
                            />
                          )}
                          <span className="font-medium truncate flex-1">
                            {bi.clothing?.name ?? bi.clothing_id}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {bi.item_state === "washed"
                              ? "مغسولة"
                              : bi.item_state === "returned_to_dorm"
                                ? "أُعيدت للإقامة"
                                : bi.item_state === "kept_at_home"
                                  ? "بقيت بالمنزل"
                                  : bi.item_state === "washing"
                                    ? "قيد الغسل"
                                    : bi.item_state === "drying"
                                      ? "تجفيف"
                                      : "بالحقيبة"}
                          </Badge>
                        </label>
                      );
                    })}
                  </div>

                  {!isFinished && (
                    <div className="flex flex-wrap gap-2">
                      {(batch.status === "in_bag" ||
                        batch.status === "packing") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={updateStage.isPending}
                          onClick={() =>
                            runBatchAction(batch.id, "arrived_home")
                          }
                          className="gap-1.5"
                        >
                          <Home className="h-3.5 w-3.5" />
                          <span>وصلت للمنزل</span>
                        </Button>
                      )}

                      {(batch.status === "at_home" ||
                        batch.status === "in_bag") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={updateStage.isPending}
                          onClick={() =>
                            runBatchAction(batch.id, "start_washing", true)
                          }
                        >
                          بدء الغسيل
                        </Button>
                      )}

                      {batch.status === "washing" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={updateStage.isPending}
                          onClick={() =>
                            runBatchAction(batch.id, "mark_drying", true)
                          }
                        >
                          قيد التجفيف
                        </Button>
                      )}

                      {batch.status !== "washed" && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={updateStage.isPending}
                          onClick={() =>
                            runBatchAction(batch.id, "finish_washing", true)
                          }
                          className="gap-1.5"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            انتهاء الغسيل{" "}
                            {selectedIds.length > 0
                              ? `(${selectedIds.length})`
                              : "(الكل)"}
                          </span>
                        </Button>
                      )}

                      {batch.status === "washed" && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={updateStage.isPending}
                          onClick={() =>
                            runBatchAction(batch.id, "return_to_dorm", true)
                          }
                          className="gap-1.5"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>
                            تأكيد العودة للإقامة{" "}
                            {selectedIds.length > 0
                              ? `(${selectedIds.length})`
                              : "(الكل)"}
                          </span>
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={updateStage.isPending}
                        onClick={() => setConfirmShortcutBatchId(batch.id)}
                      >
                        تم الغسيل والعودة للإقامة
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
        open={Boolean(confirmShortcutBatchId)}
        onOpenChange={(open) => {
          if (!open) setConfirmShortcutBatchId(null);
        }}
        title="تأكيد الغسيل والعودة للإقامة"
        description="سيتم تصفير عداد اللبس وتعيين القطع المحددة (أو الكل) كنظيفة وموجودة في الإقامة الجامعية."
        confirmLabel="تأكيد العملية"
        isLoading={updateStage.isPending}
        onConfirm={async () => {
          if (!confirmShortcutBatchId) return;
          runBatchAction(confirmShortcutBatchId, "washed_and_returned", true);
          setConfirmShortcutBatchId(null);
        }}
      />
    </div>
  );
}
