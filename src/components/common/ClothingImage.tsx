import { useEffect, useState } from "react";
import { COLOR_MAP, ITEM_TYPE_MAP } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useSignedImageUrl } from "@/hooks/useSignedUrl";
import type { ItemType } from "@/types/wardrobe";

interface ClothingImageProps {
  imagePath?: string | null;
  imageUrl?: string | null;
  alt: string;
  itemType?: ItemType;
  color?: string;
  size?: "sm" | "md" | "lg" | "full";
  className?: string;
  imgClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<ClothingImageProps["size"]>, string> = {
  sm: "h-12 w-12 rounded-xl",
  md: "h-20 w-20 rounded-xl",
  lg: "h-36 w-full rounded-2xl",
  full: "h-full w-full rounded-2xl",
};

export function ClothingImage({
  imagePath,
  imageUrl,
  alt,
  itemType = "other",
  color,
  size = "md",
  className,
  imgClassName,
}: ClothingImageProps) {
  const { url, isLoading } = useSignedImageUrl(imagePath, imageUrl);
  const [hasImgError, setHasImgError] = useState(false);
  const [isImgLoaded, setIsImgLoaded] = useState(false);

  useEffect(() => {
    setHasImgError(false);
    setIsImgLoaded(false);
  }, [url]);

  const typeMeta = ITEM_TYPE_MAP[itemType] ?? ITEM_TYPE_MAP.other;
  const colorMeta = color ? COLOR_MAP[color] : undefined;
  const showImage = Boolean(url) && !hasImgError;
  const showSkeleton = isLoading || (showImage && !isImgLoaded);

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden border border-border/70 bg-muted/60",
        SIZE_CLASSES[size],
        className
      )}
    >
      {showSkeleton ? (
        <Skeleton className="absolute inset-0 h-full w-full rounded-none" />
      ) : null}

      {showImage ? (
        <img
          src={url ?? undefined}
          alt={alt}
          loading="lazy"
          onLoad={() => setIsImgLoaded(true)}
          onError={() => {
            setHasImgError(true);
            setIsImgLoaded(false);
          }}
          className={cn(
            "h-full w-full object-cover transition-opacity duration-200",
            isImgLoaded ? "opacity-100" : "opacity-0",
            imgClassName
          )}
        />
      ) : !isLoading ? (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1 select-none"
          aria-label={alt}
        >
          <span
            className={cn(
              "leading-none",
              size === "sm" ? "text-xl" : size === "md" ? "text-3xl" : "text-4xl"
            )}
            aria-hidden="true"
          >
            {typeMeta.emoji}
          </span>
          {colorMeta && size !== "sm" ? (
            <span
              className="h-2.5 w-2.5 rounded-full border border-border/80 shadow-xs"
              style={{ backgroundColor: colorMeta.hex }}
              title={colorMeta.label}
              aria-hidden="true"
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
