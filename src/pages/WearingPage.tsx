import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, Shirt, Sparkles, XCircle } from "lucide-react";
import { ClothingImage } from "@/components/common/ClothingImage";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import { WearProgressBar } from "@/components/common/WearProgressBar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useClothes,
  useRemoveAllWornItems,
  useRemoveWornItem,
} from "@/hooks/useWardrobe";

export default function WearingPage() {
  const navigate = useNavigate();
  const { data: clothes = [], isLoading } = useClothes({ status: "wearing" });
  const removeItem = useRemoveWornItem();
  const removeAll = useRemoveAllWornItems();

  const wearingItems = useMemo(
    () => clothes.filter((item) => item.status === "wearing"),
    [clothes]
  );

  const handleRemoveAll = (finalStatus: "clean" | "dirty") => {
    if (wearingItems.length === 0) return;
    removeAll.mutate(
      wearingItems.map((item) => ({
        clothing_id: item.id,
        final_status: finalStatus,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            الملابس التي أرتديها الآن
          </h1>
          <p className="text-sm text-muted-foreground">
            سجّل خلع كل قطعة واختر هل ما زالت نظيفة أم أصبحت متسخة.
          </p>
        </div>

        {wearingItems.length > 1 && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={removeAll.isPending}
              onClick={() => handleRemoveAll("clean")}
              className="gap-1.5"
            >
              <CheckCircle2 className="h-4 w-4 text-status-clean" />
              <span>خلع الكل (نظيفة)</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={removeAll.isPending}
              onClick={() => handleRemoveAll("dirty")}
              className="gap-1.5"
            >
              <XCircle className="h-4 w-4" />
              <span>خلع الكل (متسخة)</span>
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-44 rounded-2xl" />
        </div>
      ) : wearingItems.length === 0 ? (
        <EmptyState
          icon={Shirt}
          title="لا توجد ملابس مسجلة كملبوسة الآن"
          description="عند ارتداء طقم أو قطعة من خزانتك ستظهر هنا لتسجيل خلعها لاحقاً."
          actionLabel="اقتراح طقم اليوم"
          actionIcon={Sparkles}
          onAction={() => navigate("/outfits")}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {wearingItems.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <Link to={`/wardrobe/${item.id}`}>
                    <ClothingImage
                      imagePath={item.image_path}
                      imageUrl={item.image_url}
                      alt={item.name}
                      itemType={item.item_type}
                      color={item.color}
                      size="md"
                    />
                  </Link>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/wardrobe/${item.id}`}
                        className="font-bold truncate hover:underline"
                      >
                        {item.name}
                      </Link>
                      <StatusBadge item={item} />
                    </div>
                    <WearProgressBar
                      wearCount={item.wear_count}
                      maxWears={item.max_wears}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={removeItem.isPending}
                    onClick={() =>
                      removeItem.mutate({
                        clothingId: item.id,
                        finalStatus: "clean",
                      })
                    }
                    className="gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4 text-status-clean" />
                    <span>ما زالت نظيفة</span>
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={removeItem.isPending}
                    onClick={() =>
                      removeItem.mutate({
                        clothingId: item.id,
                        finalStatus: "dirty",
                      })
                    }
                    className="gap-1.5"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>أصبحت متسخة</span>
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
