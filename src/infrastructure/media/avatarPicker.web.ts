import type { AvatarImage } from '@/shared/types/profile.types';

/** The input opens synchronously inside the button gesture, as required by browsers. */
export function pickAvatar(): Promise<AvatarImage | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp';
    input.style.display = 'none';
    document.body.appendChild(input);
    const cleanup = () => { input.remove(); };
    input.oncancel = () => { cleanup(); resolve(null); };
    input.onchange = async () => {
      const file = input.files?.[0];
      cleanup();
      if (!file) { resolve(null); return; }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) { reject(new Error('Chọn ảnh JPG, PNG hoặc WebP có dung lượng tối đa 5 MB.')); return; }
      const uri = URL.createObjectURL(file);
      const image = new globalThis.Image();
      image.onload = () => resolve({ uri, fileName: `avatar.${file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'}`, size: file.size, body: file, dispose: () => URL.revokeObjectURL(uri) });
      image.onerror = () => { URL.revokeObjectURL(uri); reject(new Error('Không đọc được ảnh. Vui lòng chọn ảnh khác.')); };
      image.src = uri;
    };
    input.click();
  });
}
