import { Progress } from "@/components/ui/progress";
import { cn, getWearProgressPercent } from "@/lib/utils";

interface WearProgressBarProps {
  wearCount: number;
  maxWears: number;
  showLabel?: boolean;
  compact?: boolean;
  className?: string;
}

export function WearProgressBar({
  wearCount,
  maxWears,
  showLabel = true,
  compact = false,
  className,
}: WearProgressBarProps) {
  const safeMax = Math.max(1, maxWears);
  const safeWear = Math.max(0, wearCount);
  const percent = getWearProgressPercent(safeWear, safeMax);

  const isAtOrOverLimit = safeWear >= safeMax;
  const isNearLimit =
    !isAtOrOverLimit &&
    ((safeMax > 1 && safeWear >= safeMax - 1) || percent >= 70);

  const indicatorColorClass = isAtOrOverLimit
    ? "bg-status-dirty"
    : isNearLimit
      ? "bg-status-warning"
      : "bg-status-clean";

  const textColorClass = isAtOrOverLimit
    ? "text-status-dirty-foreground"
    : isNearLimit
      ? "text-status-warning-foreground"
      : "text-muted-foreground";

  const statusText = isAtOrOverLimit
    ? "بلغت الحد الأقصى للبس"
    : isNearLimit
      ? "تحتاج غسيل قريباً"
      : "جاهزة للبس";

  return (
    <div className={cn("space-y-1.5", className)}>
      {showLabel && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {!compact && (
            <span className={cn("font-medium", textColorClass)}>
              {statusText}
            </span>
          )}
          <span
            dir="ltr"
            className={cn(
              "tabular-nums font-semibold ms-auto",
              isAtOrOverLimit
                ? "text-status-dirty"
                : isNearLimit
                  ? "text-status-warning"
                  : "text-foreground"
            )}
          >
            {safeWear}/{safeMax}
          </span>
        </div>
      )}
      <Progress
        value={percent}
        className={cn(compact ? "h-1.5" : "h-2")}
        indicatorClassName={indicatorColorClass}
        aria-label={`عداد اللبس ${safeWear} من ${safeMax}`}
      />
    </div>
  );
}
