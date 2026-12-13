import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MAX_CHAPTER_CHAT_QUESTION_LENGTH } from '@/application/chapterChat/chapterChat.ports';
import { AppIcon } from '@/presentation/components/common/AppIcon';
import { useChapterChat } from '@/presentation/hooks/customer/useChapterChat';
import {
  CHAPTER_CHAT_SUGGESTIONS,
  canReloadChapterChat,
  chapterChatErrorMessage,
  parseChapterChatAnswer,
  splitInlineMarks,
} from '@/presentation/utils/chapterChat.utils';
import { CustomerTheme as C } from '@/shared/constants/customerTheme.constants';

export interface ChapterChatTarget {
  bookId: string;
  chapterId: string;
  title: string;
}

const COUNTER_FROM = MAX_CHAPTER_CHAT_QUESTION_LENGTH - 200;

const formatDate = (value: string) => {
  const date = new Date(value);
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

export function ChapterChatModal({ bookId, chapterId, title, onClose }: ChapterChatTarget & { onClose: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { state, controller, isReady, isSignedIn, isSupported } = useChapterChat(bookId, chapterId);
  const [draft, setDraft] = useState('');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const canType = isSignedIn && !state.blocked && !state.isLoading;
  const canSend = canType && !state.isSending && draft.trim().length > 0 && draft.trim().length <= MAX_CHAPTER_CHAT_QUESTION_LENGTH;

  const send = async (text: string) => {
    if (!controller) return;
    setDraft('');
    // Gửi lỗi thì trả lại câu hỏi vào ô nhập để người dùng không phải gõ lại
    if (!(await controller.send(text))) setDraft((current) => current || text);
  };

  const goToLogin = () => {
    onClose();
    router.push({ pathname: '/(auth)/login', params: { returnTo: `/book/${bookId}` } });
  };

  const isEmpty = !state.isLoading && state.messages.length === 0 && !state.pendingQuestion;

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
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Quay lại trình phát" onPress={onClose} style={styles.iconButton}>
              <AppIcon name="chevronLeft" size={23} color={C.text} />
            </Pressable>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.title}>Hỏi AI về chương</Text>
              <Text numberOfLines={1} style={styles.subtitle}>{title}</Text>
            </View>
            {isSignedIn && state.conversation && !state.blocked && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bắt đầu cuộc trò chuyện mới"
                disabled={state.isSending || state.isLoading}
                onPress={() => { void controller?.newConversation(); }}
                style={[styles.newButton, (state.isSending || state.isLoading) && styles.disabled]}
              >
                <Text style={styles.newButtonText}>Mới</Text>
              </Pressable>
            )}
          </View>

          {state.conversations.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsBar} contentContainerStyle={styles.tabs}>
              {state.conversations.map((item, index) => {
                const selected = item.id === state.conversation?.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    disabled={state.isSending}
                    onPress={() => { void controller?.select(item.id); }}
                    style={[styles.tab, selected && styles.tabSelected]}
                  >
                    <Text style={[styles.tabText, selected && styles.tabTextSelected]}>
                      {`#${state.conversations.length - index} · ${formatDate(item.createdAt)}`}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {!isSupported ? (
            <Center icon="info" text="Sách minh họa chưa hỗ trợ hỏi đáp AI." />
          ) : !isReady ? (
            <Center loading text="Đang kiểm tra phiên đăng nhập…" />
          ) : !isSignedIn || state.blocked === 'login' ? (
            <Center icon="lock" text="Đăng nhập để hỏi AI về nội dung chương này.">
              <Action label="Đăng nhập" onPress={goToLogin} />
            </Center>
          ) : state.blocked ? (
            <Center icon="lock" text={chapterChatErrorMessage(state.error ?? 'forbidden')} />
          ) : (
            <ScrollView
              ref={scroll}
              style={styles.messages}
              contentContainerStyle={styles.messagesContent}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
            >
              {state.isLoading && state.messages.length === 0 && (
                <View style={styles.loading}><ActivityIndicator color={C.accent} /></View>
              )}
              {isEmpty && (
                <View style={styles.intro}>
                  <AppIcon name="chat" size={34} color={C.accent} />
                  <Text style={styles.introTitle}>Hỏi bất cứ điều gì về chương này</Text>
                  <Text style={styles.introText}>AI chỉ trả lời dựa trên nội dung của chương đang nghe.</Text>
                  {CHAPTER_CHAT_SUGGESTIONS.map((suggestion) => (
                    <Pressable
                      key={suggestion}
                      accessibilityRole="button"
                      disabled={!canType || state.isSending}
                      onPress={() => { void send(suggestion); }}
                      style={styles.suggestion}
                    >
                      <Text style={styles.suggestionText}>{suggestion}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {state.messages.map((item) => (
                <View key={item.id} style={styles.turn}>
                  <Question text={item.message} />
                  <View style={styles.answer}>
                    <Answer text={item.answer} />
                  </View>
                </View>
              ))}
              {state.pendingQuestion && (
                <View style={styles.turn}>
                  <Question text={state.pendingQuestion} />
                  <View style={[styles.answer, styles.thinking]} accessibilityLiveRegion="polite">
                    <ActivityIndicator size="small" color={C.accent} />
                    <Text style={styles.thinkingText}>AI đang đọc chương và trả lời…</Text>
                  </View>
                </View>
              )}
            </ScrollView>
          )}

          {state.error && !state.blocked && (
            <View style={styles.error} accessibilityRole="alert">
              <Text style={styles.errorText}>{chapterChatErrorMessage(state.error)}</Text>
              {canReloadChapterChat(state.error) && (
                <Pressable accessibilityRole="button" onPress={() => { void controller?.refresh(); }}>
                  <Text style={styles.errorAction}>Thử lại</Text>
                </Pressable>
              )}
            </View>
          )}

          {isSignedIn && !state.blocked && isSupported && (
            <View style={styles.composer}>
              <View style={styles.inputBox}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  editable={canType && !state.isSending}
                  placeholder="Nhập câu hỏi về chương…"
                  placeholderTextColor={C.muted}
                  multiline
                  maxLength={MAX_CHAPTER_CHAT_QUESTION_LENGTH}
                  accessibilityLabel="Câu hỏi cho AI"
                  style={styles.input}
                />
                {draft.length >= COUNTER_FROM && (
                  <Text style={styles.counter}>{draft.length}/{MAX_CHAPTER_CHAT_QUESTION_LENGTH}</Text>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Gửi câu hỏi"
                accessibilityState={{ disabled: !canSend }}
                disabled={!canSend}
                onPress={() => { void send(draft); }}
                style={[styles.sendButton, !canSend && styles.disabled]}
              >
                {state.isSending
                  ? <ActivityIndicator size="small" color={C.background} />
                  : <AppIcon name="arrowRight" size={21} color={C.background} />}
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function Question({ text }: { text: string }) {
  return (
    <View style={styles.question}>
      <Text style={styles.questionText}>{text}</Text>
    </View>
  );
}

function Inline({ text }: { text: string }) {
  return (
    <>
      {splitInlineMarks(text).map((part, index) => (
        <Text key={index} style={part.bold ? styles.bold : part.code ? styles.code : undefined}>{part.text}</Text>
      ))}
    </>
  );
}

function Answer({ text }: { text: string }) {
  return (
    <View style={styles.answerBody}>
      {parseChapterChatAnswer(text).map((block, index) =>
        block.type === 'paragraph' ? (
          <Text key={index} style={styles.answerText}><Inline text={block.text} /></Text>
        ) : (
          <View key={index} style={styles.list}>
            {block.items.map((item, itemIndex) => (
              <View key={itemIndex} style={styles.listItem}>
                <Text style={styles.answerText}>{block.ordered ? `${itemIndex + 1}.` : '•'}</Text>
                <Text style={[styles.answerText, styles.listText]}><Inline text={item} /></Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

function Center({ icon, text, loading, children }: {
  icon?: 'info' | 'lock';
  text: string;
  loading?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={styles.center}>
      {loading ? <ActivityIndicator color={C.accent} /> : icon && <AppIcon name={icon} size={32} color={C.muted} />}
      <Text style={styles.centerText}>{text}</Text>
      {children}
    </View>
  );
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: C.border },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0, gap: 3 },
  title: { color: C.text, fontSize: 16, fontWeight: '700' },
  subtitle: { color: C.secondary, fontSize: 13 },
  newButton: { minHeight: 36, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 10, backgroundColor: C.accentLight },
  newButtonText: { color: C.accent, fontSize: 13, fontWeight: '700' },
  tabsBar: { flexGrow: 0, borderBottomWidth: 1, borderColor: C.border },
  tabs: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  tab: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface },
  tabSelected: { borderColor: C.accent, backgroundColor: C.accentLight },
  tabText: { color: C.secondary, fontSize: 12, fontVariant: ['tabular-nums'] },
  tabTextSelected: { color: C.accent, fontWeight: '700' },
  messages: { flex: 1 },
  messagesContent: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, gap: 18, flexGrow: 1 },
  loading: { paddingVertical: 40 },
  intro: { alignItems: 'center', gap: 10, paddingTop: 28 },
  introTitle: { color: C.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  introText: { color: C.secondary, fontSize: 13, lineHeight: 20, textAlign: 'center', marginBottom: 8 },
  suggestion: { alignSelf: 'stretch', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface },
  suggestionText: { color: C.text, fontSize: 14 },
  turn: { gap: 10 },
  question: { alignSelf: 'flex-end', maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderBottomRightRadius: 4, backgroundColor: C.accent },
  questionText: { color: C.background, fontSize: 14, lineHeight: 21 },
  answer: { alignSelf: 'flex-start', maxWidth: '92%', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderBottomLeftRadius: 4, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  answerBody: { gap: 8 },
  answerText: { color: C.text, fontSize: 14, lineHeight: 22 },
  bold: { fontWeight: '700' },
  code: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), backgroundColor: C.border },
  list: { gap: 4 },
  listItem: { flexDirection: 'row', gap: 6 },
  listText: { flex: 1 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thinkingText: { color: C.secondary, fontSize: 13 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 12, marginBottom: 8, padding: 12, borderRadius: 10, backgroundColor: C.accentLight },
  errorText: { flex: 1, color: C.accentDark, fontSize: 13, lineHeight: 19 },
  errorAction: { color: C.accent, fontSize: 13, fontWeight: '700' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, borderTopWidth: 1, borderColor: C.border },
  inputBox: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface, paddingHorizontal: 12, paddingVertical: 8 },
  input: { color: C.text, fontSize: 15, lineHeight: 21, minHeight: 24, maxHeight: 120, padding: 0 },
  counter: { alignSelf: 'flex-end', color: C.muted, fontSize: 11, marginTop: 2 },
  sendButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent },
  disabled: { opacity: 0.45 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 16 },
  centerText: { color: C.secondary, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  action: { minHeight: 44, paddingHorizontal: 22, justifyContent: 'center', borderRadius: 12, backgroundColor: C.accent },
  actionText: { color: C.background, fontSize: 14, fontWeight: '700' },
});
