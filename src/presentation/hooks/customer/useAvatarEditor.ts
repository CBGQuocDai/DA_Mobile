import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { pickAvatar } from '@/infrastructure/media/avatarPicker';
import { profileStore } from '@/presentation/stores/profile.store';
import type { AvatarImage } from '@/shared/types/profile.types';
import { useAccountAction } from './useCustomerProfile';

export function useAvatarEditor(sessionId: number) {
  const action = useAccountAction(sessionId);
  const [candidate, setCandidate] = useState<AvatarImage | null>(null);
  const [picking, setPicking] = useState(false);
  const current = useRef<AvatarImage | null>(null);
  const generation = useRef(0);
  const selecting = useRef(false);
  const uploading = useRef(false);
  const discard = useCallback(() => { current.current?.dispose(); current.current = null; setCandidate(null); }, []);
  useFocusEffect(useCallback(() => {
    generation.current += 1;
    setPicking(false);
    return () => {
      generation.current += 1;
      // Keep the cached file alive until an upload already in progress settles.
      if (!uploading.current) discard();
    };
  }, [sessionId, discard]));
  const choose = () => {
    if (selecting.current || uploading.current) return;
    selecting.current = true;
    setPicking(true);
    const version = generation.current;
    void action.run(async () => {
      try {
        const image = await pickAvatar();
        if (!image) return;
        if (version !== generation.current) { image.dispose(); return; }
        discard(); current.current = image; setCandidate(image);
      } finally { selecting.current = false; if (generation.current === version) setPicking(false); }
    });
  };
  const save = () => {
    const image = current.current;
    if (!image || uploading.current) return;
    uploading.current = true;
    const version = generation.current;
    void action.run(async () => {
      try { await profileStore.updateAvatar(image); }
      finally {
        uploading.current = false;
        if (generation.current !== version) discard();
      }
    }, 'Đã cập nhật ảnh đại diện.', discard);
  };
  return { ...action, candidate, picking, choose, save, discard };
}
