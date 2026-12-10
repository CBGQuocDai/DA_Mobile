import {
  ChapterChatError,
  isValidChapterChatQuestion,
  type ChapterChatConversation,
  type ChapterChatFailure,
  type ChapterChatMessage,
  type ChapterChatRepository,
} from './chapterChat.ports';

export interface ChapterChatState {
  conversations: ChapterChatConversation[];
  conversation: ChapterChatConversation | null;
  messages: ChapterChatMessage[];
  /** Câu hỏi đang chờ AI trả lời, hiện ngay để người dùng thấy đã gửi. */
  pendingQuestion: string | null;
  isLoading: boolean;
  isSending: boolean;
  /** Không hỏi tiếp được cho đến khi đăng nhập lại hoặc có quyền. */
  blocked: 'login' | 'forbidden' | 'unavailable' | null;
  error: ChapterChatFailure | null;
}

export const EMPTY_CHAPTER_CHAT_STATE: ChapterChatState = {
  conversations: [],
  conversation: null,
  messages: [],
  pendingQuestion: null,
  isLoading: false,
  isSending: false,
  blocked: null,
  error: null,
};

const merge = (messages: ChapterChatMessage[]) =>
  Array.from(new Map(messages.map((message) => [message.id, message])).values());

const kindOf = (error: unknown): ChapterChatFailure =>
  error instanceof ChapterChatError ? error.kind : 'unknown';

/**
 * Use case hỏi đáp theo chương (cùng logic với FE). Mỗi lần đổi cuộc trò chuyện hoặc dừng sẽ hủy
 * request cũ, nên response về muộn không ghi đè trạng thái mới.
 */
export function createChapterChat(repository: ChapterChatRepository) {
  let state = EMPTY_CHAPTER_CHAT_STATE;
  let active = false;
  let revision = 0;
  let abort = new AbortController();
  const listeners = new Set<() => void>();

  const publish = (patch: Partial<ChapterChatState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  const current = (version: number) => active && version === revision && !abort.signal.aborted;

  const advance = () => {
    revision += 1;
    abort.abort();
    abort = new AbortController();
    return revision;
  };

  const fail = (error: unknown, missingConversationId?: number) => {
    const kind = kindOf(error);
    const blocked =
      kind === 'sessionExpired' ? 'login' : kind === 'forbidden' ? 'forbidden' : kind === 'unavailable' ? 'unavailable' : null;
    const removedId = kind === 'conversationMissing' ? (missingConversationId ?? state.conversation?.id) : undefined;
    const resetActive = removedId != null && state.conversation?.id === removedId;
    publish({
      error: kind,
      pendingQuestion: null,
      ...(blocked ? { blocked, messages: [] } : {}),
      ...(removedId != null
        ? {
            conversations: state.conversations.filter((item) => item.id !== removedId),
            ...(resetActive ? { conversation: null, messages: [] } : {}),
          }
        : {}),
    });
  };

  const loadMessages = async (conversation: ChapterChatConversation, version: number) => {
    const messages = await repository.messages(conversation.id, abort.signal);
    if (!current(version)) return;
    publish({ conversation, messages, error: null });
  };

  const initialize = async () => {
    if (!active) return;
    const version = advance();
    let loadingId: number | undefined;
    publish({ ...EMPTY_CHAPTER_CHAT_STATE, isLoading: true });
    try {
      const conversations = await repository.conversations(abort.signal);
      if (!current(version)) return;
      publish({ conversations });
      if (conversations[0]) {
        loadingId = conversations[0].id;
        await loadMessages(conversations[0], version);
      }
    } catch (error) {
      if (current(version)) fail(error, loadingId);
    } finally {
      if (current(version)) publish({ isLoading: false });
    }
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    start: () => {
      active = true;
      return initialize();
    },
    stop: () => {
      active = false;
      advance();
    },
    /** Tải lại cuộc trò chuyện đang mở, hoặc cả danh sách nếu chưa có. */
    refresh: async () => {
      if (!active || state.isLoading || state.isSending || state.blocked) return;
      if (!state.conversation || state.error === 'conversationMissing') return initialize();
      const version = revision;
      const conversation = state.conversation;
      publish({ isLoading: true, error: null });
      try {
        await loadMessages(conversation, version);
      } catch (error) {
        if (current(version)) fail(error, conversation.id);
      } finally {
        if (current(version)) publish({ isLoading: false });
      }
    },
    select: async (id: number) => {
      if (!active || state.isSending || !Number.isSafeInteger(id) || id <= 0) return;
      const conversation = state.conversations.find((item) => item.id === id);
      if (!conversation || id === state.conversation?.id) return;
      const version = advance();
      publish({ conversation, messages: [], pendingQuestion: null, isLoading: true, error: null, blocked: null });
      try {
        await loadMessages(conversation, version);
      } catch (error) {
        if (current(version)) fail(error);
      } finally {
        if (current(version)) publish({ isLoading: false });
      }
    },
    newConversation: async () => {
      if (!active || state.isSending || state.isLoading || state.blocked) return;
      const version = revision;
      publish({ isLoading: true, error: null });
      try {
        const conversation = await repository.create(abort.signal);
        if (!current(version)) return;
        advance();
        publish({
          conversation,
          conversations: [conversation, ...state.conversations],
          messages: [],
          pendingQuestion: null,
          isLoading: false,
        });
      } catch (error) {
        if (current(version)) fail(error);
      } finally {
        if (current(version)) publish({ isLoading: false });
      }
    },
    /** Gửi câu hỏi; tự tạo cuộc trò chuyện ở lần hỏi đầu. Trả về true khi đã có câu trả lời. */
    send: async (rawMessage: string): Promise<boolean> => {
      if (!active || state.isSending || state.isLoading || state.blocked) return false;
      const message = rawMessage.trim();
      if (!isValidChapterChatQuestion(message)) {
        publish({ error: 'invalidQuestion' });
        return false;
      }
      const version = revision;
      publish({ isSending: true, pendingQuestion: message, error: null });
      let conversation = state.conversation;
      try {
        if (!conversation) {
          conversation = await repository.create(abort.signal);
          if (!current(version)) return false;
          publish({ conversation, conversations: [conversation, ...state.conversations] });
        }
        const saved = await repository.send(conversation.id, message, abort.signal);
        if (!current(version)) return false;
        publish({ messages: merge([...state.messages, saved]), pendingQuestion: null, error: null });
        return true;
      } catch (error) {
        if (current(version)) fail(error, conversation?.id);
        return false;
      } finally {
        if (current(version)) publish({ isSending: false, pendingQuestion: null });
      }
    },
  };
}

export type ChapterChatController = ReturnType<typeof createChapterChat>;
