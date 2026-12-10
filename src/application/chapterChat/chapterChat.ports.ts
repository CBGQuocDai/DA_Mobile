/** Hỏi đáp AI theo chương: kiểu dữ liệu và port, không phụ thuộc HTTP hay React. */
export interface ChapterChatScope {
  bookId: number;
  chapterId: number;
}

export interface ChapterChatConversation extends ChapterChatScope {
  id: number;
  createdAt: string;
}

export interface ChapterChatMessage {
  id: number;
  message: string;
  answer: string;
  createdAt: string;
}

export type ChapterChatFailure =
  | 'sessionExpired'
  | 'forbidden'
  | 'unavailable'
  | 'conversationMissing'
  | 'contentInvalid'
  | 'contentTooLong'
  | 'contentEmpty'
  | 'emptyAnswer'
  | 'providerUnavailable'
  | 'invalidResponse'
  | 'connection'
  | 'invalidQuestion'
  | 'unknown';

/** Lỗi nghiệp vụ; mã HTTP và mã lỗi BE được chuẩn hóa ở adapter. */
export class ChapterChatError extends Error {
  constructor(readonly kind: ChapterChatFailure) {
    super(kind);
    this.name = 'ChapterChatError';
  }
}

/** Khớp @Size(max = 2000) của ChapterChatMessageRequest phía BE. */
export const MAX_CHAPTER_CHAT_QUESTION_LENGTH = 2000;

export const isValidChapterChatQuestion = (message: string) =>
  Boolean(message.trim()) && message.trim().length <= MAX_CHAPTER_CHAT_QUESTION_LENGTH;

export interface ChapterChatRepository {
  conversations(signal: AbortSignal): Promise<ChapterChatConversation[]>;
  create(signal: AbortSignal): Promise<ChapterChatConversation>;
  messages(conversationId: number, signal: AbortSignal): Promise<ChapterChatMessage[]>;
  send(conversationId: number, message: string, signal: AbortSignal): Promise<ChapterChatMessage>;
}
