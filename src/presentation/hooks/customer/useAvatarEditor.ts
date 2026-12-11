import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { pickAvatar } from '@/infrastructure/media/avatarPicker';
import { profileStore } from '@/presentation/stores/profile.store';
import { useAccountAction } from './useCustomerProfile';

export function useAvatarEditor(sessionId: number) {
  const action = useAccountAction(sessionId);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const generation = useRef(0);
  useFocusEffect(useCallback(() => {
    generation.current += 1;
    setPreviewUri(null);
    return () => { generation.current += 1; };
  }, [sessionId]));
  const choose = () => {
    const version = generation.current;
    void action.run(async () => {
      const image = await pickAvatar();
      if (!image) return false;
      if (version !== generation.current) { image.dispose(); return false; }
      setPreviewUri(image.uri);
      try {
        await profileStore.updateAvatar(image);
        return true;
      } finally {
        image.dispose();
        if (generation.current === version) setPreviewUri(null);
      }
    }, 'Đã cập nhật ảnh đại diện.');
  };
  return { ...action, previewUri, choose };
}
