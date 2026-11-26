import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TRAVEL_LOCATION_LABELS } from "@/lib/constants";
import { getArabicErrorMessage } from "@/lib/utils";
import { travelService } from "@/services/travelService";
import type {
  CreateTravelItemInput,
  TravelLocation,
  TravelSessionWithItems,
} from "@/types/wardrobe";
import { useAuth } from "./useAuth";
import { wardrobeKeys } from "./queryKeys";

export function useTravelSessions() {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.travel(),
    queryFn: () => travelService.getTravelSessions(),
    enabled: isConfigured && isAuthenticated,
    staleTime: 30 * 1000,
  });
}

export function useCreateTravelSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      origin: TravelLocation;
      destination: TravelLocation;
      plannedDate?: string | null;
      durationDays?: number | null;
      items?: CreateTravelItemInput[];
      notes?: string | null;
    }) => travelService.createTravelSession(params),
    onSuccess: (_res, vars) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.travel() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success(
        `تم إنشاء خطة السفر إلى ${TRAVEL_LOCATION_LABELS[vars.destination]}`
      );
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر إنشاء جلسة السفر."));
    },
  });
}

export function useToggleTravelItemPacked() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      travelId: string;
      clothingId: string;
      isPacked: boolean;
    }) => travelService.toggleTravelItemPacked(params),
    onMutate: async ({ travelId, clothingId, isPacked }) => {
      await queryClient.cancelQueries({ queryKey: wardrobeKeys.travel() });
      const previous = queryClient.getQueryData<TravelSessionWithItems[]>(
        wardrobeKeys.travel()
      );

      queryClient.setQueryData<TravelSessionWithItems[]>(
        wardrobeKeys.travel(),
        (old) =>
          old?.map((session) =>
            session.id !== travelId
              ? session
              : {
                  ...session,
                  items: session.items.map((item) =>
                    item.clothing_id === clothingId
                      ? { ...item, is_packed: isPacked }
                      : item
                  ),
                }
          )
      );

      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(wardrobeKeys.travel(), context.previous);
      }
      toast.error(
        getArabicErrorMessage(error, "تعذر تحديث حالة توضيب القطعة.")
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.travel() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
    },
  });
}

export function useConfirmTravelArrival() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (travelId: string) =>
      travelService.confirmTravelArrival(travelId),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.travel() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.settings() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });

      const destLabel = response.destination
        ? TRAVEL_LOCATION_LABELS[response.destination]
        : "الوجهة";
      const moved = response.moved_count ?? 0;
      toast.success(
        `تم تأكيد الوصول إلى ${destLabel} ونقل ${moved} قطعة`
      );
    },
    onError: (error) => {
      toast.error(
        getArabicErrorMessage(error, "تعذر تأكيد الوصول ونقل الملابس.")
      );
    },
  });
}

export function useCancelTravelSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (travelId: string) =>
      travelService.cancelTravelSession(travelId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.travel() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothes() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success("تم إلغاء جلسة السفر وإرجاع القطع لمواقعها");
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر إلغاء جلسة السفر."));
    },
  });
}
