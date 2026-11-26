import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import {
  compressClothingImage,
  generateClothingImagePath,
  validateImageFile,
} from "@/lib/image-compression";
import { CLOTHES_STORAGE_BUCKET } from "@/lib/constants";
import { getArabicErrorMessage } from "@/lib/utils";
import { requireAuthenticatedUserId } from "./serviceUtils";

const DEFAULT_SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour
const CACHE_REFRESH_BUFFER_MS = 5 * 60 * 1000; // refresh 5 minutes before expiry
const MISSING_CACHE_TTL_MS = 30 * 1000; // avoid hammering storage for deleted objects

interface CachedSignedUrlEntry {
  url: string | null;
  expiresAt: number;
}

const signedUrlCache = new Map<string, CachedSignedUrlEntry>();
const inflightSingleRequests = new Map<string, Promise<string | null>>();

function isExternalOrInlineUrl(path: string): boolean {
  return (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("data:") ||
    path.startsWith("blob:")
  );
}

function getCachedUrl(path: string): string | null | undefined {
  const entry = signedUrlCache.get(path);
  if (!entry) return undefined;
  if (Date.now() >= entry.expiresAt) {
    signedUrlCache.delete(path);
    return undefined;
  }
  return entry.url;
}

function setCachedUrl(
  path: string,
  url: string | null,
  ttlSeconds: number
): void {
  const now = Date.now();
  const expiresAt =
    url === null
      ? now + MISSING_CACHE_TTL_MS
      : now + Math.max(30_000, ttlSeconds * 1000 - CACHE_REFRESH_BUFFER_MS);
  signedUrlCache.set(path, { url, expiresAt });
}

export function invalidateSignedUrlCache(path?: string): void {
  if (path) {
    signedUrlCache.delete(path);
    return;
  }
  signedUrlCache.clear();
}

export async function createSignedUrl(
  path: string | null | undefined,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<string | null> {
  const normalized = path?.trim();
  if (!normalized) return null;
  if (isExternalOrInlineUrl(normalized)) return normalized;
  if (!isSupabaseConfigured) return null;

  const cached = getCachedUrl(normalized);
  if (cached !== undefined) {
    return cached;
  }

  const existingPromise = inflightSingleRequests.get(normalized);
  if (existingPromise) {
    return existingPromise;
  }

  const request = (async () => {
    try {
      const { data, error } = await supabase.storage
        .from(CLOTHES_STORAGE_BUCKET)
        .createSignedUrl(normalized, expiresInSeconds);

      if (error || !data?.signedUrl) {
        setCachedUrl(normalized, null, expiresInSeconds);
        return null;
      }

      setCachedUrl(normalized, data.signedUrl, expiresInSeconds);
      return data.signedUrl;
    } catch {
      setCachedUrl(normalized, null, expiresInSeconds);
      return null;
    } finally {
      inflightSingleRequests.delete(normalized);
    }
  })();

  inflightSingleRequests.set(normalized, request);
  return request;
}

export async function createSignedUrls(
  paths: Array<string | null | undefined>,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<Record<string, string | null>> {
  const result: Record<string, string | null> = {};
  const uniquePaths = Array.from(
    new Set(
      paths
        .map((p) => p?.trim())
        .filter((p): p is string => Boolean(p))
    )
  );

  if (uniquePaths.length === 0) {
    return result;
  }

  const uncachedStoragePaths: string[] = [];

  for (const path of uniquePaths) {
    if (isExternalOrInlineUrl(path)) {
      result[path] = path;
      continue;
    }

    if (!isSupabaseConfigured) {
      result[path] = null;
      continue;
    }

    const cached = getCachedUrl(path);
    if (cached !== undefined) {
      result[path] = cached;
    } else {
      uncachedStoragePaths.push(path);
    }
  }

  if (uncachedStoragePaths.length === 0) {
    return result;
  }

  try {
    const { data, error } = await supabase.storage
      .from(CLOTHES_STORAGE_BUCKET)
      .createSignedUrls(uncachedStoragePaths, expiresInSeconds);

    if (error || !data) {
      for (const path of uncachedStoragePaths) {
        setCachedUrl(path, null, expiresInSeconds);
        result[path] = null;
      }
      return result;
    }

    for (const item of data) {
      const itemPath = item.path ?? "";
      if (!itemPath) continue;
      if (item.error || !item.signedUrl) {
        setCachedUrl(itemPath, null, expiresInSeconds);
        result[itemPath] = null;
      } else {
        setCachedUrl(itemPath, item.signedUrl, expiresInSeconds);
        result[itemPath] = item.signedUrl;
      }
    }

    for (const path of uncachedStoragePaths) {
      if (!(path in result)) {
        setCachedUrl(path, null, expiresInSeconds);
        result[path] = null;
      }
    }

    return result;
  } catch {
    for (const path of uncachedStoragePaths) {
      setCachedUrl(path, null, expiresInSeconds);
      result[path] = null;
    }
    return result;
  }
}

export async function uploadClothingImage(
  file: File,
  explicitUserId?: string
): Promise<{ path: string; signedUrl: string | null }> {
  const validation = validateImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error ?? "ملف الصورة غير صالح.");
  }

  const userId = explicitUserId ?? (await requireAuthenticatedUserId());
  const compressed = await compressClothingImage(file);
  const mimeType = compressed.type || file.type || "image/jpeg";
  const path = generateClothingImagePath(userId, mimeType);

  const { error } = await supabase.storage
    .from(CLOTHES_STORAGE_BUCKET)
    .upload(path, compressed, {
      contentType: mimeType,
      cacheControl: "3600",
      upsert: false,
    });

  if (error) {
    throw new Error(
      getArabicErrorMessage(error, "تعذر رفع صورة القطعة، يرجى المحاولة مرة أخرى.")
    );
  }

  invalidateSignedUrlCache(path);
  const signedUrl = await createSignedUrl(path);

  return { path, signedUrl };
}

export async function removeClothingImage(
  path: string | null | undefined
): Promise<void> {
  const normalized = path?.trim();
  if (!normalized || isExternalOrInlineUrl(normalized) || !isSupabaseConfigured) {
    return;
  }

  invalidateSignedUrlCache(normalized);

  try {
    await supabase.storage.from(CLOTHES_STORAGE_BUCKET).remove([normalized]);
  } catch {
    // Missing or already-deleted storage objects should not block item deletion/replacement
  }
}

export const storageService = {
  uploadClothingImage,
  createSignedUrl,
  createSignedUrls,
  removeClothingImage,
  invalidateSignedUrlCache,
};
