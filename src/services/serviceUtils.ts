import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { getArabicErrorMessage } from "@/lib/utils";
import type { Json } from "@/types/database";
import type { ActivityActionType, RpcActionResponse } from "@/types/wardrobe";

const RPC_ERROR_CODE_MAP: Record<string, string> = {
  OUTFIT_NOT_FOUND: "لم يتم العثور على الطقم المطلوب.",
  NOT_FOUND: "لم يتم العثور على العنصر المطلوب.",
  EMPTY_OUTFIT: "يرجى اختيار قطعة واحدة على الأقل للبس.",
  ITEMS_NOT_FOUND: "تعذر العثور على إحدى القطع المحددة.",
  EMPTY_BATCH: "يرجى اختيار قطعة واحدة على الأقل لإنشاء دفعة الغسيل.",
  ITEM_ALREADY_IN_ACTIVE_BATCH: "إحدى القطع المحددة موجودة بالفعل في دفعة غسيل نشطة.",
  BATCH_CANCELLED: "لا يمكن تعديل دفعة غسيل ملغاة.",
  NO_ITEMS_SELECTED: "يرجى تحديد قطعة واحدة على الأقل.",
  SESSION_CLOSED: "هذه الرحلة مغلقة ولا يمكن تعديلها.",
  ITEM_NOT_FOUND: "لم يتم العثور على القطعة داخل هذه الرحلة.",
  CLOTHING_NOT_FOUND: "لم يتم العثور على قطعة الملابس.",
  KEEP_AT_ORIGIN: "القطع المحددة للبقاء في المكان الحالي لا يمكن وضعها في الحقيبة.",
  SESSION_CANCELLED: "لا يمكن تأكيد الوصول لرحلة ملغاة.",
  ALREADY_ARRIVED: "تم تأكيد الوصول لهذه الرحلة مسبقاً ولا يمكن إلغاؤها.",
};

export function ensureSupabaseConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      "إعدادات الاتصال بقاعدة البيانات غير مكتملة. يرجى ضبط متغيرات Supabase أولاً."
    );
  }
}

export async function requireAuthenticatedUserId(): Promise<string> {
  ensureSupabaseConfigured();

  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw new Error(
      getArabicErrorMessage(
        sessionError,
        "انتهت جلسة الدخول، يرجى تسجيل الدخول مجدداً."
      )
    );
  }

  if (session?.user?.id) {
    return session.user.id;
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user?.id) {
    throw new Error("انتهت جلسة الدخول، يرجى تسجيل الدخول مجدداً.");
  }

  return user.id;
}

export function throwArabicServiceError(error: unknown, fallback: string): never {
  throw new Error(getArabicErrorMessage(error, fallback));
}

export function parseRpcActionResponse(
  data: Json | null | undefined,
  error: unknown,
  options?: {
    fallbackError?: string;
    allowConfirmationRequired?: boolean;
  }
): RpcActionResponse {
  const fallback =
    options?.fallbackError ?? "تعذر تنفيذ العملية، يرجى المحاولة مجدداً.";

  if (error) {
    throwArabicServiceError(error, fallback);
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(fallback);
  }

  const response = data as unknown as RpcActionResponse;

  if (
    response.ok === false &&
    !(
      options?.allowConfirmationRequired &&
      (response.requires_confirmation || response.requires_force)
    )
  ) {
    const codeMessage = response.code
      ? RPC_ERROR_CODE_MAP[response.code]
      : undefined;
    const rawMsg =
      typeof response.warning === "string" && response.warning.trim()
        ? response.warning
        : response.message;

    throw new Error(codeMessage ?? getArabicErrorMessage(rawMsg, fallback));
  }

  return response;
}

export async function logWebActivity(params: {
  userId: string;
  actionType: ActivityActionType;
  summary: string;
  clothingId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await supabase.from("activity_logs").insert({
      user_id: params.userId,
      clothing_id: params.clothingId ?? null,
      action_type: params.actionType,
      source: "web",
      summary: params.summary,
      metadata: (params.metadata ?? {}) as Json,
    });
  } catch {
    // Non-blocking activity log
  }
}
