import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { chapterContentService } from '@/infrastructure/api/services/chapterContent.service';
import { AppIcon } from '@/presentation/components/common/AppIcon';
import {
  READER_METRICS,
  paginateChapterBlocks,
  parseChapterBlocks,
  type ReaderBlock,
  type ReaderTextNode,
} from '@/presentation/utils/chapterReader.utils';
import { CustomerTheme as C } from '@/shared/constants/customerTheme.constants';
import { ApiError } from '@/shared/errors/ApiError';
import type { PlayerChapter } from '@/shared/types/player.types';

export interface ChapterReaderModalProps {
  bookId: string;
  bookTitle: string;
  chapters: PlayerChapter[];
  chapterIndex: number;
  onSelectChapter: (index: number) => void;
  onBuy?: () => void;
  onClose: () => void;
}

type LoadedState =
  | { status: 'ready'; raw: string }
  | { status: 'error'; message: string; locked?: boolean; canRetry?: boolean };
type ReaderState = { status: 'loading' } | LoadedState;

const MAX_READER_WIDTH = 640;
const HORIZONTAL_PADDING = 16;
const LEFT_TAP_RATIO = 0.4;
const RIGHT_TAP_RATIO = 0.6;

const ALIGN_MAP: Record<string, TextStyle['textAlign']> = {
  left: 'left',
  center: 'center',
  right: 'right',
  justify: 'justify',
};

const isChapterUnlocked = (chapter?: PlayerChapter) => Boolean(chapter && (chapter.canPlay ?? chapter.isFree));

function renderInline(nodes: ReaderTextNode[]) {
  return nodes.map((node, index) => {
    const text = node.text ?? '';
    if (!text) return null;
    const marks = new Set((node.marks ?? []).map((mark) => mark.type));
    const style = [
      marks.has('bold') && styles.bold,
      marks.has('italic') && styles.italic,
      marks.has('underline') && styles.underline,
    ];
    return (
      <Text key={index} style={style}>
        {text}
      </Text>
    );
  });
}

function ReaderImage({ src, caption, maxWidth }: { src?: string; caption?: string; maxWidth: number }) {
  const [failed, setFailed] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(16 / 10);
  const height = Math.min(READER_METRICS.imageMaxHeight, Math.max(120, Math.round(maxWidth / aspectRatio)));

  return (
    <View style={styles.figure}>
      {src && !failed ? (
        <Image
          source={{ uri: src }}
          accessibilityLabel={caption || 'Hình minh họa'}
          contentFit="contain"
          style={[styles.image, { height }]}
          onLoad={(event) => {
            const { width, height: loadedHeight } = event.source;
            if (width > 0 && loadedHeight > 0) setAspectRatio(width / loadedHeight);
          }}
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={styles.imageFallback}>
          <Text style={styles.imageFallbackText}>Không hiển thị được ảnh.</Text>
        </View>
      )}
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

function ReaderTable({
  rows,
  headerRows,
  caption,
  contentWidth,
}: {
  rows: string[][];
  headerRows: number;
  caption?: string;
  contentWidth: number;
}) {
  const colCount = rows[0]?.length ?? 0;
  if (colCount === 0) return null;
  const colWidth = Math.max(120, Math.floor((contentWidth - 2) / colCount));

  return (
    <View style={styles.figure}>
      <ScrollView horizontal showsHorizontalScrollIndicator style={styles.tableScroll}>
        <View style={styles.table}>
          {rows.map((row, rowIndex) => {
            const isHeader = rowIndex < headerRows;
            return (
              <View
                key={rowIndex}
                style={[
                  styles.tableRow,
                  isHeader && styles.tableHeaderRow,
                  rowIndex === rows.length - 1 && styles.tableLastRow,
                ]}
              >
                {row.map((cell, cellIndex) => (
                  <View
                    key={cellIndex}
                    style={[
                      styles.tableCell,
                      { width: colWidth },
                      cellIndex === row.length - 1 && styles.tableLastCell,
                    ]}
                  >
                    <Text style={isHeader ? styles.tableHeaderText : styles.tableCellText}>
                      {cell}
                    </Text>
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      </ScrollView>
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

/** Trình đọc từng trang với vùng chạm trái/phải vô hình; audio vẫn phát tiếp khi đọc. */
export function ChapterReaderModal({
  bookId,
  bookTitle,
  chapters,
  chapterIndex,
  onSelectChapter,
  onBuy,
  onClose,
}: ChapterReaderModalProps) {
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chapter = chapters[chapterIndex];
  const chapterId = chapter?.id ?? '';
  const chapterTitle = chapter?.title || `Chương ${chapterIndex + 1}`;
  const chapterKey = `${bookId}:${chapterId}`;

  const [attempt, setAttempt] = useState(0);
  const requestKey = `${chapterKey}:${attempt}`;
  const [result, setResult] = useState<{ key: string; state: LoadedState } | null>(null);
  const state: ReaderState = result?.key === requestKey ? result.state : { status: 'loading' };

  const [pageState, setPageState] = useState<{ key: string; index: number } | null>(null);
  const pendingEdgeRef = useRef<'start' | 'end'>('start');
  const pageScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const containerWidth = Math.min(windowWidth, MAX_READER_WIDTH);
  const pageWidth = Math.max(220, containerWidth - HORIZONTAL_PADDING * 2);

  useEffect(() => {
    if (!chapterId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const raw = await chapterContentService.getContent(bookId, chapterId, controller.signal);
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, state: { status: 'ready', raw } });
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const failure = error instanceof ApiError ? error : null;
        setResult({
          key: requestKey,
          state: {
            status: 'error',
            locked: failure?.status === 403,
            canRetry: failure?.status !== 403 && failure?.status !== 404,
            message: failure?.message ?? 'Không tải được nội dung chương. Vui lòng thử lại.',
          },
        });
      }
    })();
    return () => controller.abort();
  }, [bookId, chapterId, requestKey]);

  const rawContent = state.status === 'ready' ? state.raw : null;
  const blocks = useMemo(() => (rawContent == null ? [] : parseChapterBlocks(rawContent)), [rawContent]);
  const pages = useMemo(
    () => paginateChapterBlocks(blocks, chapterTitle),
    [blocks, chapterTitle],
  );

  const activePageIndex = useMemo(() => {
    const lastIndex = Math.max(0, pages.length - 1);
    if (pageState?.key === chapterKey) {
      return Math.min(Math.max(0, pageState.index), lastIndex);
    }
    return pendingEdgeRef.current === 'end' ? lastIndex : 0;
  }, [chapterKey, pageState, pages.length]);

  useEffect(() => {
    pageScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [chapterKey, activePageIndex]);

  if (!chapter) return null;

  const hasPrevChapter = chapterIndex > 0;
  const hasNextChapter = chapterIndex + 1 < chapters.length;
  const nextChapterLocked = hasNextChapter && !isChapterUnlocked(chapters[chapterIndex + 1]);
  const isLastPage = activePageIndex >= pages.length - 1;
  const currentPageBlocks: ReaderBlock[] = pages[activePageIndex] ?? [];

  const goPrevPage = () => {
    if (activePageIndex > 0) {
      pendingEdgeRef.current = 'start';
      setPageState({ key: chapterKey, index: activePageIndex - 1 });
      return;
    }
    if (!hasPrevChapter) return;
    if (isChapterUnlocked(chapters[chapterIndex - 1])) {
      pendingEdgeRef.current = 'end';
      onSelectChapter(chapterIndex - 1);
    } else {
      onBuy?.();
    }
  };

  const goNextPage = () => {
    if (activePageIndex + 1 < pages.length) {
      pendingEdgeRef.current = 'start';
      setPageState({ key: chapterKey, index: activePageIndex + 1 });
      return;
    }
    if (!hasNextChapter) return;
    if (isChapterUnlocked(chapters[chapterIndex + 1])) {
      pendingEdgeRef.current = 'start';
      onSelectChapter(chapterIndex + 1);
    } else {
      onBuy?.();
    }
  };

  // Dùng tọa độ pageX so với khung đọc để chạm vào bất kỳ <Text> con nào vẫn xác định đúng vùng trái/phải
  const handlePageTap = (event: GestureResponderEvent) => {
    const containerLeft = (windowWidth - containerWidth) / 2;
    const relX = event.nativeEvent.pageX - containerLeft;
    if (relX < containerWidth * LEFT_TAP_RATIO) {
      goPrevPage();
    } else if (relX > containerWidth * RIGHT_TAP_RATIO) {
      goNextPage();
    }
  };

  const footerHint = isLastPage && hasNextChapter
    ? nextChapterLocked
      ? 'Chạm phải để mua sách'
      : 'Chạm phải sang chương tiếp'
    : 'Chạm trái / phải để lật trang';

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose}>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng trình đọc"
            onPress={onClose}
            style={styles.back}
          >
            <AppIcon name="chevronLeft" size={23} color={C.text} />
          </Pressable>
          <View style={styles.heading}>
            <Text numberOfLines={1} style={styles.bookTitle}>
              {bookTitle}
            </Text>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.chapterHeaderTitle}>
              {chapterTitle}
            </Text>
          </View>
        </View>

        <View style={styles.stage}>
          {state.status === 'loading' && (
            <View style={styles.center} accessibilityLiveRegion="polite">
              <ActivityIndicator color={C.accent} />
              <Text style={styles.message}>Đang tải nội dung chương…</Text>
            </View>
          )}

          {state.status === 'error' && (
            <View style={styles.center}>
              <Text accessibilityRole="alert" style={styles.message}>
                {state.message}
              </Text>
              {state.locked && onBuy ? (
                <Pressable accessibilityRole="button" onPress={onBuy} style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>Mua trọn bộ</Text>
                </Pressable>
              ) : state.canRetry ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAttempt((value) => value + 1)}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Thử lại</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          {state.status === 'ready' && (
            <ScrollView
              ref={pageScrollRef}
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={styles.pageScrollContent}
            >
              <Pressable
                accessibilityRole="none"
                onPress={handlePageTap}
                style={styles.pageCanvas}
              >
                {currentPageBlocks.map((block, index) => {
                  switch (block.type) {
                    case 'title':
                      return (
                        <Text key={`t:${index}`} accessibilityRole="header" style={styles.articleTitle}>
                          {block.text}
                        </Text>
                      );
                    case 'paragraph': {
                      const textAlign = ALIGN_MAP[block.align ?? ''] ?? 'justify';
                      return (
                        <Text key={`p:${index}`} style={[styles.paragraph, { textAlign }]}>
                          {renderInline(block.content)}
                        </Text>
                      );
                    }
                    case 'image':
                      return (
                        <ReaderImage
                          key={`i:${chapterId}:${activePageIndex}:${index}:${block.src ?? ''}`}
                          src={block.src}
                          caption={block.caption}
                          maxWidth={pageWidth}
                        />
                      );
                    case 'table':
                      return (
                        <ReaderTable
                          key={`tb:${index}`}
                          rows={block.rows}
                          headerRows={block.headerRows}
                          caption={block.caption}
                          contentWidth={pageWidth}
                        />
                      );
                  }
                })}
                {blocks.length === 0 && (
                  <Text style={styles.emptyText}>Chương này chưa có nội dung để đọc.</Text>
                )}
              </Pressable>
            </ScrollView>
          )}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerMeta}>
            Chương {chapterIndex + 1}/{chapters.length}
          </Text>
          {state.status === 'ready' && (
            <>
              <Text numberOfLines={1} style={styles.footerHint}>
                {footerHint}
              </Text>
              <Text style={styles.footerPage}>
                Trang {activePageIndex + 1}/{pages.length}
              </Text>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  header: {
    width: '100%',
    maxWidth: MAX_READER_WIDTH,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0, gap: 1, paddingRight: 10 },
  bookTitle: { color: C.secondary, fontSize: 11, fontWeight: '600' },
  chapterHeaderTitle: { color: C.text, fontSize: 14, fontWeight: '700' },
  stage: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_READER_WIDTH,
    alignSelf: 'center',
  },
  pageScrollContent: { flexGrow: 1 },
  pageCanvas: {
    flexGrow: 1,
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingTop: 12,
    paddingBottom: 6,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  message: { color: C.secondary, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  primaryButton: {
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: C.accent,
  },
  primaryButtonText: { color: C.background, fontSize: 13, fontWeight: '700' },
  secondaryButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: C.accentLight,
  },
  secondaryButtonText: { color: C.accent, fontSize: 13, fontWeight: '700' },
  articleTitle: {
    color: C.text,
    fontSize: READER_METRICS.titleFontSize,
    lineHeight: READER_METRICS.titleLineHeight,
    fontWeight: '700',
    marginBottom: READER_METRICS.titleGap,
  },
  paragraph: {
    color: C.text,
    fontSize: READER_METRICS.bodyFontSize,
    lineHeight: READER_METRICS.bodyLineHeight,
    marginBottom: READER_METRICS.paragraphGap,
  },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  underline: { textDecorationLine: 'underline' },
  emptyText: { color: C.secondary, fontSize: 14, lineHeight: 22 },
  figure: { marginVertical: 12, alignItems: 'center' },
  image: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
  },
  imageFallback: {
    width: '100%',
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.border,
    backgroundColor: C.surface,
    alignItems: 'center',
  },
  imageFallbackText: { color: C.secondary, fontSize: 12 },
  caption: {
    marginTop: 6,
    color: C.secondary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  tableScroll: { width: '100%' },
  table: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: C.background,
  },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: C.border },
  tableHeaderRow: { backgroundColor: C.surface },
  tableLastRow: { borderBottomWidth: 0 },
  tableCell: { paddingHorizontal: 10, paddingVertical: 8, borderRightWidth: 1, borderColor: C.border },
  tableLastCell: { borderRightWidth: 0 },
  tableHeaderText: { color: C.text, fontSize: 13, lineHeight: 19, fontWeight: '700' },
  tableCellText: { color: C.text, fontSize: 13, lineHeight: 19 },
  footer: {
    width: '100%',
    maxWidth: MAX_READER_WIDTH,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderColor: C.border,
  },
  footerMeta: { color: C.secondary, fontSize: 11, fontWeight: '600' },
  footerHint: { flex: 1, color: C.muted, fontSize: 11, textAlign: 'center' },
  footerPage: { color: C.text, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
