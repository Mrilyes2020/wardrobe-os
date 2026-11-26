import { Link, useNavigate } from "react-router-dom";
import { Heart, Sparkles } from "lucide-react";
import { ClothingImage } from "@/components/common/ClothingImage";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOutfits, useToggleOutfitFavorite } from "@/hooks/useOutfits";
import {
  useClothes,
  useUpdateClothingItem,
  useWearClothingItem,
  useWearOutfit,
} from "@/hooks/useWardrobe";
import { CATEGORIES } from "@/lib/constants";

export default function FavoritesPage() {
  const navigate = useNavigate();
  const { data: favoriteClothes = [] } = useClothes({ favoriteOnly: true });
  const { data: favoriteOutfits = [] } = useOutfits({ favoriteOnly: true });

  const updateItem = useUpdateClothingItem();
  const wearItem = useWearClothingItem();
  const wearOutfit = useWearOutfit();
  const toggleOutfitFav = useToggleOutfitFavorite();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">المفضلة</h1>
        <p className="text-sm text-muted-foreground">
          ملابسك وأطقمك المفضلة للوصول السريع.
        </p>
      </div>

      <Tabs defaultValue="clothes" dir="rtl">
        <TabsList>
          <TabsTrigger value="clothes">
            الملابس ({favoriteClothes.length})
          </TabsTrigger>
          <TabsTrigger value="outfits">
            الأطقم ({favoriteOutfits.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="clothes" className="mt-4">
          {favoriteClothes.length === 0 ? (
            <EmptyState
              icon={Heart}
              title="لا توجد ملابس مفضلة بعد"
              description="اضغط على أيقونة القلب في أي قطعة لإضافتها هنا."
              actionLabel="تصفح الخزانة"
              onAction={() => navigate("/wardrobe")}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {favoriteClothes.map((item) => (
                <Card key={item.id}>
                  <CardContent className="p-3.5 space-y-3">
                    <Link to={`/wardrobe/${item.id}`}>
                      <ClothingImage
                        imagePath={item.image_path}
                        imageUrl={item.image_url}
                        alt={item.name}
                        itemType={item.item_type}
                        color={item.color}
                        size="lg"
                        className="h-40"
                      />
                    </Link>
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/wardrobe/${item.id}`}
                        className="font-bold text-sm truncate hover:underline"
                      >
                        {item.name}
                      </Link>
                      <StatusBadge item={item} />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="flex-1 gap-1.5"
                        disabled={item.status === "wearing" || wearItem.isPending}
                        onClick={() =>
                          wearItem.mutate({ clothingId: item.id, force: true })
                        }
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>ارتداء</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateItem.mutate({
                            id: item.id,
                            updates: { is_favorite: false },
                          })
                        }
                      >
                        إزالة
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="outfits" className="mt-4">
          {favoriteOutfits.length === 0 ? (
            <EmptyState
              icon={Heart}
              title="لا توجد أطقم مفضلة"
              description="احفظ أي طقم مقترح في المفضلة من صفحة اقتراح الأطقم."
              actionLabel="اقتراح طقم"
              onAction={() => navigate("/outfits")}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {favoriteOutfits.map((outfit) => (
                <Card key={outfit.id}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold">{outfit.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {CATEGORIES.find((c) => c.value === outfit.occasion)
                            ?.label ?? outfit.occasion}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          toggleOutfitFav.mutate({
                            id: outfit.id,
                            isFavorite: false,
                          })
                        }
                      >
                        إزالة
                      </Button>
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
                      ارتداء الطقم
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
