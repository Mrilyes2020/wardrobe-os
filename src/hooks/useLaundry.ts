import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getArabicErrorMessage } from "@/lib/utils";
import { laundryService } from "@/services/laundryService";
import type { LaundryStageAction } from "@/types/wardrobe";
import { useAuth } from "./useAuth";
import { wardrobeKeys } from "./queryKeys";

const STAGE_ACTION_TOASTS: Record<LaundryStageAction, string> = {
  arrived_home: "تم تسجيل وصول دفعة الغسيل إلى البيت",
  start_washing: "تم بدء غسل القطع المحددة",
  mark_drying: "تم نقل القطع لمرحلة التجفيف",
  finish_washing: "اكتمل الغسيل وتم تصفير عداد اللبس للقطع المغسولة",
  return_to_dorm: "تم تسجيل إرجاع القطع النظيفة إلى الإقامة",
  washed_and_returned: "تم الغسيل والإرجاع إلى الإقامة بنجاح",
};

export function useLaundryBatches() {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.laundry(),
    queryFn: () => laundryService.getLaundryBatches(),
    enabled: isConfigured && isAuthenticated,
    staleTime: 30 * 1000,
  });
}

export function useCreateLaundryBatch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: { clothingIds: string[]; notes?: string | null }) =>
      laundryService.createLaundryBatch(params),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.laundry() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      const count = response.item_count ?? 0;
      toast.success(`تم إنشاء دفعة غسيل جديدة (${count} قطعة)`);
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر إنشاء دفعة الغسيل."));
    },
  });
}

export function useUpdateLaundryBatchStage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      batchId: string;
      action: LaundryStageAction;
      clothingIds?: string[] | null;
    }) => laundryService.updateLaundryBatchStage(params),
    onSuccess: (_response, variables) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.laundry() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.statistics(),
      });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success(STAGE_ACTION_TOASTS[variables.action]);
    },
    onError: (error) => {
      toast.error(
        getArabicErrorMessage(error, "تعذر تحديث حالة دفعة الغسيل.")
      );
    },
  });
}
