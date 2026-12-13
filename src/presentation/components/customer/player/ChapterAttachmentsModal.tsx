import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { chapterAttachmentService } from '@/infrastructure/api/services/chapterAttachment.service';
import { createChapterAttachmentPdf, type ChapterAttachmentDocument } from '@/infrastructure/media/chapterAttachmentPdf';
import { AppIcon } from '@/presentation/components/common/AppIcon';
import { CustomerTheme as C } from '@/shared/constants/customerTheme.constants';
import { ApiError } from '@/shared/errors/ApiError';

export interface ChapterAttachmentTarget {
  bookId: string;
  chapterId: string;
  title: string;
}

type PdfState =
  | { status: 'loading' }
  | { status: 'ready'; pdf: ChapterAttachmentDocument }
  | { status: 'error'; message: string; canRetry: boolean };

export function ChapterAttachmentsModal({ bookId, chapterId, title, token, onClose }: ChapterAttachmentTarget & {
  token: string | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<PdfState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const actionInProgress = useRef(false);
  const automaticallyOpened = useRef<ChapterAttachmentDocument | null>(null);
  const pdf = state.status === 'ready' ? state.pdf : null;

  useEffect(() => {
    const request = new AbortController();
    let prepared: ChapterAttachmentDocument | undefined;
    void (async () => {
      try {
        const bytes = await chapterAttachmentService.getPdf(bookId, chapterId, token, request.signal);
        if (request.signal.aborted) return;
        prepared = await createChapterAttachmentPdf(bytes, `tep-dinh-kem-sach-${bookId}-chuong-${chapterId}`);
        if (request.signal.aborted) prepared.dispose();
        else setState({ status: 'ready', pdf: prepared });
      } catch (error) {
        if (request.signal.aborted) return;
        const failure = error instanceof ApiError ? error : null;
        setState({
          status: 'error',
          message: failure?.message ?? 'Không thể mở tệp đính kèm. Vui lòng thử lại.',
          canRetry: failure?.status !== 404 && failure?.status !== 403 && failure?.status !== 401,
        });
      }
    })();
    return () => {
      request.abort();
      prepared?.dispose();
    };
  }, [bookId, chapterId, token, attempt]);

  const runAction = useCallback(async (action: () => Promise<string | undefined>, fallback: string) => {
    if (actionInProgress.current) return;
    actionInProgress.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const text = await action();
      if (text) setFeedback({ text });
    } catch {
      setFeedback({ text: fallback, error: true });
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  }, []);

  const preview = useCallback(() => {
    if (!pdf?.preview) return;
    const open = pdf.preview;
    void runAction(async () => { await open(title); return undefined; },
      'Không mở được trình đọc PDF. Bạn có thể tải tệp để xem trên thiết bị.');
  }, [pdf, runAction, title]);

  useEffect(() => {
    if (shown && pdf?.preview && automaticallyOpened.current !== pdf) {
      automaticallyOpened.current = pdf;
      preview();
    }
  }, [shown, pdf, preview]);

  const save = () => {
    if (pdf) void runAction(async () => (await pdf.save()) ? 'Đã lưu tệp PDF.' : undefined,
      'Không thể lưu PDF. Vui lòng thử lại hoặc chọn một thư mục khác.');
  };
  const close = () => { if (!actionInProgress.current) onClose(); };

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onShow={() => setShown(true)} onRequestClose={close}>
      <View
        style={[
          styles.screen,
          {
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
        accessibilityViewIsModal
      >
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại trình phát" disabled={busy} onPress={close} style={styles.back}>
            <AppIcon name="chevronLeft" size={23} color={C.text} />
          </Pressable>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>Tệp đính kèm</Text>
            <Text numberOfLines={1} style={styles.chapter}>{title}</Text>
          </View>
          {pdf && <Action label="Tải PDF" onPress={save} disabled={busy} />}
        </View>
        {state.status === 'loading' && (
          <View style={styles.center} accessibilityLiveRegion="polite">
            <ActivityIndicator color={C.accent} />
            <Text style={styles.message}>Đang tải PDF…</Text>
          </View>
        )}
        {state.status === 'error' && (
          <View style={styles.center}>
            <Text style={styles.message} accessibilityRole="alert">{state.message}</Text>
            {state.canRetry && <Action label="Thử lại" onPress={() => { setState({ status: 'loading' }); setAttempt((value) => value + 1); }} />}
          </View>
        )}
        {pdf && (pdf.preview ? (
          <View style={styles.center}>
            <AppIcon name="attachment" size={32} color={C.accent} />
            <Action label="Mở PDF" onPress={preview} disabled={busy} />
          </View>
        ) : (
          <iframe src={pdf.uri} title={`Tệp đính kèm của ${title}`} style={{ flex: 1, width: '100%', border: 0 }} />
        ))}
        {feedback && <Text accessibilityRole={feedback.error ? 'alert' : undefined} accessibilityLiveRegion="polite" style={styles.feedback}>{feedback.text}</Text>}
      </View>
    </Modal>
  );
}

function Action({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[styles.action, disabled && styles.disabled]}>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: C.border },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0, gap: 3 },
  title: { color: C.text, fontSize: 16, fontWeight: '700' },
  chapter: { color: C.secondary, fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  message: { color: C.secondary, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  feedback: { padding: 14, textAlign: 'center', color: C.text, backgroundColor: C.surface },
  action: { minHeight: 44, paddingHorizontal: 13, justifyContent: 'center', borderRadius: 11, backgroundColor: C.accentLight },
  actionLabel: { color: C.accent, fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
