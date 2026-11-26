import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import type { ClothingItem, ItemDisplayBadgeState } from "@/types/wardrobe";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

function toValidDate(input: string | Date | null | undefined): Date | null {
  if (!input) return null;
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatArabicDate(
  input: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = toValidDate(input);
  if (!date) return "—";

  return new Intl.DateTimeFormat("ar-DZ", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    ...options,
  }).format(date);
}

export function formatArabicTime(
  input: string | Date | null | undefined
): string {
  const date = toValidDate(input);
  if (!date) return "—";

  return new Intl.DateTimeFormat("ar-DZ", {
    timeZone: DEFAULT_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatArabicDateTime(
  input: string | Date | null | undefined
): string {
  const date = toValidDate(input);
  if (!date) return "—";

  return new Intl.DateTimeFormat("ar-DZ", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatRelativeTimeArabic(
  input: string | Date | null | undefined
): string {
  const date = toValidDate(input);
  if (!date) return "—";

  const diffMs = Date.now() - date.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);

  if (diffSeconds < 60) return "الآن";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    if (diffMinutes === 1) return "منذ دقيقة";
    if (diffMinutes === 2) return "منذ دقيقتين";
    if (diffMinutes <= 10) return `منذ ${diffMinutes} دقائق`;
    return `منذ ${diffMinutes} دقيقة`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    if (diffHours === 1) return "منذ ساعة";
    if (diffHours === 2) return "منذ ساعتين";
    if (diffHours <= 10) return `منذ ${diffHours} ساعات`;
    return `منذ ${diffHours} ساعة`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "أمس";
  if (diffDays === 2) return "منذ يومين";
  if (diffDays <= 10) return `منذ ${diffDays} أيام`;
  if (diffDays < 30) return `منذ ${diffDays} يوماً`;

  return formatArabicDate(date);
}

export function formatDzdPrice(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "—";
  }
  return `${new Intl.NumberFormat("ar-DZ").format(amount)} دج`;
}

export function getItemDisplayBadgeState(
  item: Pick<ClothingItem, "status" | "location" | "wear_count" | "max_wears">
): ItemDisplayBadgeState {
  if (item.status === "wearing") return "wearing";
  if (item.status === "dirty") return "dirty";
  if (item.status === "washing") return "washing";
  if (item.status === "drying") return "drying";
  if (item.location === "home") return "at_home";
  if (item.wear_count >= item.max_wears || (item.max_wears > 1 && item.wear_count >= item.max_wears - 1)) {
    return "needs_wash_soon";
  }
  return "clean";
}

export function isItemNeedsWashSoon(
  item: Pick<ClothingItem, "status" | "wear_count" | "max_wears">
): boolean {
  if (item.status !== "clean") return false;
  if (item.wear_count <= 0) return false;
  return item.wear_count >= item.max_wears || (item.max_wears > 1 && item.wear_count >= item.max_wears - 1);
}

export function getWearProgressPercent(
  wearCount: number,
  maxWears: number
): number {
  if (maxWears <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((wearCount / maxWears) * 100)));
}

export function getArabicErrorMessage(
  error: unknown,
  fallback = "حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى."
): string {
  if (!error) return fallback;

  const rawMessage =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === "object" && "message" in error
          ? String((error as { message: unknown }).message)
          : "";

  const normalized = rawMessage.toLowerCase();

  if (!rawMessage) return fallback;
  if (normalized.includes("failed to fetch") || normalized.includes("network")) {
    return "تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ثم أعد المحاولة.";
  }
  if (normalized.includes("invalid login credentials")) {
    return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  }
  if (normalized.includes("email not confirmed")) {
    return "يرجى تأكيد البريد الإلكتروني أولاً قبل تسجيل الدخول.";
  }
  if (normalized.includes("user already registered")) {
    return "هذا البريد الإلكتروني مسجل مسبقاً.";
  }
  if (normalized.includes("jwt expired") || normalized.includes("not authenticated")) {
    return "انتهت جلسة الدخول، يرجى تسجيل الدخول مجدداً.";
  }
  if (
    normalized.includes("row-level security") ||
    normalized.includes("permission denied")
  ) {
    return "ليس لديك صلاحية لتنفيذ هذا الإجراء.";
  }
  if (normalized.includes("duplicate key") || normalized.includes("unique")) {
    return "هذا العنصر أو القيمة مسجلة مسبقاً.";
  }
  if (normalized.includes("foreign key")) {
    return "تعذر إتمام العملية لوجود بيانات مرتبطة.";
  }
  if (normalized.includes("check constraint")) {
    return "القيمة المدخلة غير صالحة أو تخالف قيود النظام.";
  }
  if (normalized.includes("payload too large") || normalized.includes("size")) {
    return "حجم الملف يتجاوز الحد المسموح به.";
  }

  return rawMessage;
}
