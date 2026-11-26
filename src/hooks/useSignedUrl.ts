import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { storageService } from "@/services/storageService";
import { wardrobeKeys } from "./queryKeys";

export function useSignedImageUrl(
  imagePath?: string | null,
  fallbackUrl?: string | null
) {
  const normalizedPath = imagePath?.trim() || null;

  const query = useQuery({
    queryKey: wardrobeKeys.signedUrl(normalizedPath ?? ""),
    queryFn: () => storageService.createSignedUrl(normalizedPath),
    enabled: Boolean(normalizedPath),
    staleTime: 45 * 60 * 1000,
    gcTime: 55 * 60 * 1000,
    retry: 1,
  });

  const resolvedUrl = normalizedPath
    ? (query.data ?? fallbackUrl ?? null)
    : (fallbackUrl ?? null);

  return {
    url: resolvedUrl,
    isLoading: Boolean(normalizedPath) && query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useSignedImageUrls(
  paths: Array<string | null | undefined>
) {
  const uniquePaths = useMemo(
    () =>
      Array.from(
        new Set(
          paths
            .map((path) => path?.trim())
            .filter((path): path is string => Boolean(path))
        )
      ).sort(),
    [paths]
  );

  const pathsKey = uniquePaths.join("|");

  const query = useQuery({
    queryKey: wardrobeKeys.signedUrlsBatch(pathsKey),
    queryFn: () => storageService.createSignedUrls(uniquePaths),
    enabled: uniquePaths.length > 0,
    staleTime: 45 * 60 * 1000,
    gcTime: 55 * 60 * 1000,
    retry: 1,
  });

  return {
    urls: query.data ?? {},
    isLoading: uniquePaths.length > 0 && query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}
