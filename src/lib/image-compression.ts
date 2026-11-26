import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_SIZE_BYTES } from "@/lib/constants";

export interface ImageValidationResult {
  valid: boolean;
  error?: string;
}

export interface ImageValidationOptions {
  maxSizeBytes?: number;
}

export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
}

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function inferExtensionFromName(fileName: string): string {
  const parts = fileName.toLowerCase().split(".");
  if (parts.length < 2) return "";
  const ext = parts[parts.length - 1];
  if (ext === "jpeg" || ext === "jpg") return "jpg";
  if (ext === "png") return "png";
  if (ext === "webp") return "webp";
  return "";
}

export function validateImageFile(
  file: File,
  options?: ImageValidationOptions
): ImageValidationResult {
  if (!file) {
    return { valid: false, error: "لم يتم اختيار أي ملف صورة." };
  }

  if (file.size <= 0) {
    return { valid: false, error: "ملف الصورة المختار فارغ أو تالف." };
  }

  const normalizedType = file.type.toLowerCase();
  const inferredExt = inferExtensionFromName(file.name);
  const isAllowedType =
    (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(normalizedType) ||
    (!normalizedType && ["jpg", "png", "webp"].includes(inferredExt));

  if (!isAllowedType) {
    return {
      valid: false,
      error: "صيغة الصورة غير مدعومة. الصيغ المسموحة: JPG و PNG و WebP فقط.",
    };
  }

  const maxBytes = options?.maxSizeBytes ?? MAX_IMAGE_SIZE_BYTES;
  if (file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      valid: false,
      error: `حجم الصورة يتجاوز الحد الأقصى المسموح (${maxMb} ميغابايت).`,
    };
  }

  return { valid: true };
}

function createUuidFallback(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const randomPart = () =>
    Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .substring(1);
  return `${randomPart()}${randomPart()}-${randomPart()}-4${randomPart().slice(1)}-a${randomPart().slice(1)}-${randomPart()}${randomPart()}${randomPart()}`;
}

export function generateClothingImagePath(
  userId: string,
  mimeOrExt: string
): string {
  const cleanUserId = userId.trim();
  const normalized = mimeOrExt.trim().toLowerCase();

  let ext = MIME_TO_EXT[normalized] ?? "";
  if (!ext) {
    const cleaned = normalized.replace(/^\./, "");
    if (cleaned === "jpeg" || cleaned === "jpg") {
      ext = "jpg";
    } else if (cleaned === "png" || cleaned === "webp") {
      ext = cleaned;
    } else if (cleaned.includes(".")) {
      ext = inferExtensionFromName(cleaned) || "webp";
    } else {
      ext = "webp";
    }
  }

  return `${cleanUserId}/${createUuidFallback()}.${ext}`;
}

export async function compressClothingImage(
  file: File,
  options?: CompressImageOptions
): Promise<File> {
  const maxDimension = options?.maxDimension ?? 1200;
  const quality = options?.quality ?? 0.82;

  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function" ||
    typeof Image === "undefined"
  ) {
    return file;
  }

  let objectUrl = "";
  try {
    objectUrl = URL.createObjectURL(file);

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image load failed"));
      image.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      return file;
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const targetMime =
      file.type === "image/png" ? "image/webp" : file.type || "image/webp";

    const compressedBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (blob) => resolve(blob),
        targetMime === "image/png" ? "image/webp" : targetMime,
        quality
      );
    });

    if (!compressedBlob || compressedBlob.size === 0) {
      return file;
    }

    if (compressedBlob.size >= file.size && scale === 1) {
      return file;
    }

    const outputMime = compressedBlob.type || "image/webp";
    const ext = MIME_TO_EXT[outputMime] ?? "webp";
    const baseName = file.name.replace(/\.[^.]+$/, "") || "clothing";

    return new File([compressedBlob], `${baseName}.${ext}`, {
      type: outputMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
