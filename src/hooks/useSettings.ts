import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getArabicErrorMessage } from "@/lib/utils";
import {
  settingsService,
  type UpdateUserSettingsInput,
} from "@/services/settingsService";
import { useAuth } from "./useAuth";
import { useTheme } from "./useTheme";
import { wardrobeKeys } from "./queryKeys";

export function useUserSettings() {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.settings(),
    queryFn: () => settingsService.getUserSettings(),
    enabled: isConfigured && isAuthenticated,
    staleTime: 2 * 60 * 1000,
  });
}

export function useUpdateUserSettings() {
  const queryClient = useQueryClient();
  const { setTheme } = useTheme();

  return useMutation({
    mutationFn: (updates: UpdateUserSettingsInput) =>
      settingsService.upsertUserSettings(updates),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(wardrobeKeys.settings(), updated);
      if (variables.theme !== undefined) {
        setTheme(updated.theme, { syncRemote: false });
      }
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      void queryClient.invalidateQueries({
        queryKey: wardrobeKeys.activityLogs(),
      });
      toast.success("تم حفظ الإعدادات بنجاح");
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر حفظ الإعدادات."));
    },
  });
}
