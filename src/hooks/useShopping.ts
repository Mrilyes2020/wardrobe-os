import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getArabicErrorMessage } from "@/lib/utils";
import {
  shoppingService,
  type CreateShoppingItemInput,
  type UpdateShoppingItemInput,
} from "@/services/shoppingService";
import type { ShoppingItem } from "@/types/wardrobe";
import { useAuth } from "./useAuth";
import { wardrobeKeys } from "./queryKeys";

export function useShoppingItems() {
  const { isAuthenticated, isConfigured } = useAuth();

  return useQuery({
    queryKey: wardrobeKeys.shopping(),
    queryFn: () => shoppingService.getShoppingItems(),
    enabled: isConfigured && isAuthenticated,
    staleTime: 60 * 1000,
  });
}

export function useCreateShoppingItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateShoppingItemInput) =>
      shoppingService.createShoppingItem(input),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.shopping() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      toast.success(`تمت إضافة "${created.name}" إلى قائمة المشتريات`);
    },
    onError: (error) => {
      toast.error(
        getArabicErrorMessage(error, "تعذر إضافة العنصر إلى قائمة المشتريات.")
      );
    },
  });
}

export function useUpdateShoppingItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      updates,
    }: {
      id: string;
      updates: UpdateShoppingItemInput;
    }) => shoppingService.updateShoppingItem(id, updates),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.shopping() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      toast.success("تم تحديث العنصر");
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر تحديث العنصر."));
    },
  });
}

export function useTogglePurchased() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isPurchased }: { id: string; isPurchased: boolean }) =>
      shoppingService.togglePurchased(id, isPurchased),
    onMutate: async ({ id, isPurchased }) => {
      await queryClient.cancelQueries({ queryKey: wardrobeKeys.shopping() });
      const previous = queryClient.getQueryData<ShoppingItem[]>(
        wardrobeKeys.shopping()
      );

      queryClient.setQueryData<ShoppingItem[]>(
        wardrobeKeys.shopping(),
        (old) =>
          old?.map((item) =>
            item.id === id
              ? {
                  ...item,
                  is_purchased: isPurchased,
                  purchased_at: isPurchased ? new Date().toISOString() : null,
                }
              : item
          )
      );

      return { previous };
    },
    onSuccess: (_data, { isPurchased }) => {
      toast.success(
        isPurchased ? "تم وضع علامة تم الشراء" : "تمت إعادته لقائمة الشراء"
      );
    },
    onError: (error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(wardrobeKeys.shopping(), context.previous);
      }
      toast.error(getArabicErrorMessage(error, "تعذر تحديث حالة الشراء."));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.shopping() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
    },
  });
}

export function useDeleteShoppingItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => shoppingService.deleteShoppingItem(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.shopping() });
      void queryClient.invalidateQueries({ queryKey: wardrobeKeys.summary() });
      toast.success("تم حذف العنصر من قائمة المشتريات");
    },
    onError: (error) => {
      toast.error(getArabicErrorMessage(error, "تعذر حذف العنصر."));
    },
  });
}
