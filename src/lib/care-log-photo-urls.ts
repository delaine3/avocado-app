import type { SupabaseClient } from "@supabase/supabase-js";

type StoredCareLogPhoto = {
  photo_url: string;
  storage_path?: string | null;
};

const PUBLIC_OBJECT_PREFIX = "/storage/v1/object/public/care-log-photos/";

export function getCareLogPhotoStoragePath(photo: StoredCareLogPhoto): string | null {
  if (photo.storage_path) return photo.storage_path;

  try {
    const pathname = new URL(photo.photo_url).pathname;
    const index = pathname.indexOf(PUBLIC_OBJECT_PREFIX);
    if (index === -1) return null;
    return decodeURIComponent(pathname.slice(index + PUBLIC_OBJECT_PREFIX.length));
  } catch {
    return null;
  }
}

export async function withSignedCareLogPhotoUrls<T extends StoredCareLogPhoto>(
  supabase: SupabaseClient,
  photos: T[],
  expiresInSeconds = 60 * 60,
): Promise<T[]> {
  if (!photos.length) return photos;

  const paths = Array.from(
    new Set(
      photos
        .map(getCareLogPhotoStoragePath)
        .filter((path): path is string => Boolean(path)),
    ),
  );

  if (!paths.length) return photos;

  const { data, error } = await supabase.storage
    .from("care-log-photos")
    .createSignedUrls(paths, expiresInSeconds);

  if (error || !data) return photos;

  const signedByPath = new Map<string, string>();
  data.forEach((item, index) => {
    if (item?.signedUrl) signedByPath.set(paths[index], item.signedUrl);
  });

  return photos.map((photo) => {
    const path = getCareLogPhotoStoragePath(photo);
    const signedUrl = path ? signedByPath.get(path) : null;
    return signedUrl ? { ...photo, photo_url: signedUrl } : photo;
  });
}
