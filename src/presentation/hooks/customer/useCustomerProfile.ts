import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { profileStore } from '@/presentation/stores/profile.store';
import { favoritesStore } from '@/presentation/stores/favorites.store';

export function useProfileSnapshot() {
  return useSyncExternalStore(profileStore.subscribe, profileStore.getSnapshot, profileStore.getServerSnapshot);
}

export function useAccountSummary() {
  const profile = useProfileSnapshot();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const version = generation.current;
    setRefreshing(true); setError(null);
    try { await Promise.all([profileStore.refresh(), profileStore.loadBooks(), favoritesStore.load()]); }
    catch { if (generation.current === version) setError('Chưa cập nhật được thông tin tài khoản. Vui lòng thử lại.'); }
    finally { if (generation.current === version) setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => {
    generation.current += 1;
    setError(null); setRefreshing(false);
    if (profile.userId) void reload();
    return () => { generation.current += 1; };
  }, [profile.sessionId, profile.userId, reload]));
  return { profile, refreshing, error, reload };
}

/** Feedback belongs to one visit to one screen, never to a shared store. */
export function useAccountAction(sessionId: number) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const generation = useRef(0);
  const focused = useRef(false);
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useFocusEffect(useCallback(() => {
    focused.current = true; generation.current += 1;
    setError(null); setNotice(null); setBusy(false);
    return () => {
      focused.current = false; generation.current += 1;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [sessionId]));
  const run = async (work: () => Promise<boolean | void>, message?: string, onSuccess?: () => void) => {
    if (running.current || !focused.current) return;
    running.current = true;
    const version = generation.current;
    if (timer.current) clearTimeout(timer.current);
    setBusy(true); setError(null); setNotice(null);
    try {
      const completed = await work();
      if (completed === false || !focused.current || generation.current !== version) return;
      onSuccess?.();
      if (message) {
        setNotice(message);
        timer.current = setTimeout(() => { if (generation.current === version) setNotice(null); }, 3000);
      }
    } catch (cause) {
      if (focused.current && generation.current === version) setError(cause instanceof Error ? cause.message : 'Chưa lưu được thay đổi. Vui lòng thử lại.');
    } finally {
      running.current = false;
      if (focused.current && generation.current === version) setBusy(false);
    }
  };
  return { busy, error, notice, run };
}
