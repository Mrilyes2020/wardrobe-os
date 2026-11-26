import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getArabicErrorMessage } from "@/lib/utils";
import { outfitService } from "@/services/outfitService";
import type { Occasion, OutfitWithItems } from "@/types/wardrobe";
import { useAuth } from "./useAuth";
import { wardrobeKeys } from "./queryKeys";

export function useOutfits(filters?: {
  occasion?: Occasion | "all";
  favoriteOnly?: boolean;
}) {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.outfitsList(filters),
    queryFn: () => outfitService.getOutfits(filters),
    enabled: isConfigured && isAuthenticated,
    staleTime: 60 * 1000,
  });
}

export function useCreateOutfit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      name: string;
      occasion: Occasion;
      clothingIds: string[];
      isFavorite?: boolean;
    }) => outfitService.createOutfit(input),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.outfits() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success(`تم حفظ الطقم "${created.name}"`);
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر حفظ الطقم الجديد."));
    },
  });
}

export function useToggleOutfitFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isFavorite }: { id: string; isFavorite: boolean }) =>
      outfitService.toggleOutfitFavorite(id, isFavorite),
    onMutate: async ({ id, isFavorite }) => {
      await queryClient.cancelQueries({ queryKey: wardrobeKeys.outfits() });
      const previous = queryClient.getQueriesData<OutfitWithItems[]>({
        queryKey: wardrobeKeys.outfits(),
      });

      queryClient.setQueriesData<OutfitWithItems[]>(
        { queryKey: wardrobeKeys.outfits() },
        (old) =>
          old?.map((outfit) =>
            outfit.id === id ? { ...outfit, is_favorite: isFavorite } : outfit
          )
      );

      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      toast.error(
        getArabicErrorMessage(error, "تعذر تحديث حالة المفضلة للطقم.")
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.outfits() });
    },
  });
}

export function useDeleteOutfit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => outfitService.deleteOutfit(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.outfits() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success("تم حذف الطقم المحفوظ");
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر حذف الطقم."));
    },
  });
}
