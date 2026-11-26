import { Badge } from "@/components/ui/badge";
import {
  DISPLAY_BADGE_STYLES,
  LOCATION_MAP,
  STATUS_MAP,
} from "@/lib/constants";
import { cn, getItemDisplayBadgeState } from "@/lib/utils";
import type {
  ClothingItem,
  ClothingLocation,
  ClothingStatus,
  ItemDisplayBadgeState,
} from "@/types/wardrobe";

interface StatusBadgeProps {
  item?: Pick<
    ClothingItem,
    "status" | "location" | "wear_count" | "max_wears"
  >;
  state?: ItemDisplayBadgeState;
  status?: ClothingStatus;
  location?: ClothingLocation;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({
  item,
  state,
  status,
  location,
  showDot = true,
  className,
}: StatusBadgeProps) {
  let label = "";
  let badgeClass = "";
  let dotClass = "";

  if (item || state) {
    const resolvedState = state ?? getItemDisplayBadgeState(item!);
    const meta = DISPLAY_BADGE_STYLES[resolvedState];
    label = meta.label;
    badgeClass = meta.badgeClass;
    dotClass = meta.dotClass;
  } else if (status) {
    const meta = STATUS_MAP[status];
    label = meta.label;
    badgeClass = meta.badgeClass;
    dotClass = meta.dotClass;
  } else if (location) {
    const meta = LOCATION_MAP[location];
    label = meta.shortLabel;
    badgeClass = meta.badgeClass;
    dotClass = "";
  } else {
    return null;
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 font-medium whitespace-nowrap",
        badgeClass,
        className
      )}
    >
      {showDot && dotClass && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotClass)}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </Badge>
  );
}
