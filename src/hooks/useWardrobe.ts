import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getArabicErrorMessage } from "@/lib/utils";
import {
  wardrobeService,
  type ClothesFilters,
  type CreateClothingItemInput,
  type UpdateClothingItemInput,
} from "@/services/wardrobeService";
import type {
  ClothingItem,
  Occasion,
  RemoveAllWornItemInput,
  WearFinalStatus,
} from "@/types/wardrobe";
import { useAuth } from "./useAuth";
import { wardrobeKeys } from "./queryKeys";

export { wardrobeKeys };

export function useClothes(filters?: ClothesFilters) {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.clothesList(filters),
    queryFn: () => wardrobeService.getClothes(filters),
    enabled: isConfigured && isAuthenticated,
    staleTime: 60 * 1000,
  });
}

export function useClothingItem(id?: string | null) {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.clothingDetail(id ?? ""),
    queryFn: () => wardrobeService.getClothingById(id!),
    enabled: isConfigured && isAuthenticated && Boolean(id),
    staleTime: 60 * 1000,
  });
}

export function useWardrobeSummary() {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.summary(),
    queryFn: () => wardrobeService.getWardrobeSummary(),
    enabled: isConfigured && isAuthenticated,
    staleTime: 30 * 1000,
  });
}

export function useCreateClothingItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateClothingItemInput) =>
      wardrobeService.createClothingItem(input),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success(`تمت إضافة "${created.name}" إلى خزانتك`);
    },
    onError: (error) => {
      toast.error(
        getArabicErrorMessage(error, "تعذر إضافة القطعة الجديدة.")
      );
    },
  });
}

export function useUpdateClothingItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      updates,
    }: {
      id: string;
      updates: UpdateClothingItemInput;
    }) => wardrobeService.updateClothingItem(id, updates),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        wardrobeKeys.clothingDetail(updated.id),
        updated
      );
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.outfits() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success(`تم تحديث "${updated.name}"`);
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر تحديث بيانات القطعة."));
    },
  });
}

export function useDeleteClothingItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => wardrobeService.deleteClothingItem(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: wardrobeKeys.clothingDetail(id) });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.outfits() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.laundry() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.travel() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success("تم حذف القطعة من الخزانة");
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر حذف القطعة."));
    },
  });
}

export function useBulkUpdateClothes() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      ids,
      updates,
    }: {
      ids: string[];
      updates: Partial<
        Pick<
          ClothingItem,
          "location" | "status" | "category" | "categories" | "season" | "is_favorite"
        >
      >;
    }) => wardrobeService.bulkUpdateClothes(ids, updates),
    onSuccess: (items) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success(`تم تحديث ${items.length} قطعة بنجاح`);
    },
    onError: (error) => {
      toast.error(
        getArabicErrorMessage(error, "تعذر تنفيذ التحديث الجماعي.")
      );
    },
  });
}

export function useWearClothingItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      clothingId: string;
      occasion?: Occasion | null;
      outfitId?: string | null;
      force?: boolean;
      idempotencyKey?: string | null;
    }) => wardrobeService.wearClothingItem(params),
    onSuccess: (response) => {
      if (response.requires_confirmation || response.requires_force) {
        return;
      }

      if (response.already_wearing) {
        toast.info("هذه القطعة مسجلة كملبوسة حالياً بالفعل");
        return;
      }

      if (response.item) {
        queryClient.setQueryData(
          wardrobeKeys.clothingDetail(response.item.id),
          response.item
        );
      }

      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.wearHistory(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });

      const itemName = response.item?.name ?? "القطعة";
      toast.success(`تم تسجيل ارتداء "${itemName}"`);

      if (response.warning_max_wears_reached) {
        toast.warning(
          "وصلت القطعة للحد الأقصى للبس — يُنصح بغسلها بعد خلعها"
        );
      }
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر تسجيل ارتداء القطعة."));
    },
  });
}

export function useWearOutfit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      clothingIds: string[];
      occasion?: Occasion | null;
      outfitId?: string | null;
      force?: boolean;
    }) => wardrobeService.wearOutfit(params),
    onSuccess: (response) => {
      if (response.requires_confirmation || response.requires_force) {
        return;
      }

      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.wearHistory(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.outfits() });

      const count = response.worn_count ?? response.items?.length ?? 0;
      toast.success(`تم تسجيل ارتداء الطقم (${count} قطعة)`);
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر تسجيل ارتداء الطقم."));
    },
  });
}

export function useRemoveWornItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      clothingId: string;
      finalStatus: WearFinalStatus;
      notes?: string | null;
    }) => wardrobeService.removeWornItem(params),
    onSuccess: (response) => {
      if (response.item) {
        queryClient.setQueryData(
          wardrobeKeys.clothingDetail(response.item.id),
          response.item
        );
      }

      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.wearHistory(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });

      const statusLabel =
        response.final_status === "clean" ? "نظيفة" : "متسخة";
      toast.success(
        `تم تسجيل خلع "${response.item?.name ?? "القطعة"}" (${statusLabel})`
      );

      if (response.max_wears_notice) {
        toast.warning(response.max_wears_notice);
      }
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر تسجيل خلع القطعة."));
    },
  });
}

export function useRemoveAllWornItems() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (items: RemoveAllWornItemInput[]) =>
      wardrobeService.removeAllWornItems(items),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.wearHistory(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });

      const count = response.removed_count ?? 0;
      toast.success(`تم تسجيل خلع ${count} قطعة بنجاح`);

      if (
        Array.isArray(response.reached_max_wears_ids) &&
        response.reached_max_wears_ids.length > 0
      ) {
        toast.warning(
          `${response.reached_max_wears_ids.length} قطعة وصلت للحد الأقصى للبس وتحتاج غسيل قريباً`
        );
      }
    },
    onError: (error) => {
      toast.error(
        getArabicErrorMessage(error, "تعذر تسجيل خلع الملابس الحالية.")
      );
    },
  });
}
