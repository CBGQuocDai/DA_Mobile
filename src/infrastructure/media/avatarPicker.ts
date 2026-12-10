import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import type { AvatarImage } from '@/shared/types/profile.types';

/** System file selection needs no broad photo-library or camera permission. */
export async function pickAvatar(): Promise<AvatarImage | null> {
  const result = await File.pickFileAsync({ mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] });
  if (result.canceled) return null;
  const original = result.result;
  const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[original.type]
    || /\.(jpe?g|png|webp)$/i.exec(original.name)?.[1]?.toLowerCase();
  if (!extension || original.size <= 0 || original.size > 5 * 1024 * 1024) throw new Error('Chọn ảnh JPG, PNG hoặc WebP có dung lượng tối đa 5 MB.');
  const file = new File(Paths.cache, `avatar-${Date.now()}.${extension}`);
  try {
    await original.copy(file);
    const decoded = await Image.loadAsync({ uri: file.uri }, { maxWidth: 1024, maxHeight: 1024 });
    decoded.release();
    return { uri: file.uri, fileName: file.name, size: file.size, body: file, dispose: () => { try { if (file.exists) file.delete(); } catch { /* Cache cleanup can retry on next launch. */ } } };
  } catch {
    try { if (file.exists) file.delete(); } catch { /* Best effort. */ }
    throw new Error('Không đọc được ảnh. Vui lòng chọn ảnh JPG, PNG hoặc WebP khác.');
  }
}
