import axios from 'axios';

import {
  ChapterChatError,
  isValidChapterChatQuestion,
  type ChapterChatConversation,
  type ChapterChatFailure,
  type ChapterChatMessage,
  type ChapterChatRepository,
  type ChapterChatScope,
} from '@/application/chapterChat/chapterChat.ports';
import type { ApiResponse } from '@/shared/types/api.types';
import { apiClient } from '../config/apiClient';

/** Đọc danh sách nhanh; gửi câu hỏi phải chờ Gemini trả lời nên cho lâu hơn. */
const READ_TIMEOUT_MS = 15_000;
const SEND_TIMEOUT_MS = 95_000;

interface ConversationDto extends ChapterChatConversation {
  updatedAt: string;
}

/** Mã HTTP và mã lỗi của BE (BusinessError) → lỗi nghiệp vụ, giống adapter của FE. */
export function chapterChatFailureOf(status?: number, code?: number): ChapterChatFailure {
  if (status === 401 || code === 4001) return 'sessionExpired';
  if (status === 403) return 'forbidden';
  if (code === 4006 || code === 4013) return 'unavailable';
  if (code === 4016) return 'contentInvalid';
  if (code === 4099) return 'invalidQuestion';
  if (code === 4400 || status === 404) return 'conversationMissing';
  if (code === 4402 || status === 413) return 'contentTooLong';
  if (code === 4403 || status === 422) return 'contentEmpty';
  if (code === 5021) return 'emptyAnswer';
  if (code === 5031 || status === 503 || status === 429) return 'providerUnavailable';
  return 'unknown';
}

const positiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const isDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

const validConversation = (value: ConversationDto | undefined, scope: ChapterChatScope) =>
  Boolean(value) &&
  value!.bookId === scope.bookId &&
  value!.chapterId === scope.chapterId &&
  positiveInt(value!.id) &&
  isDate(value!.createdAt);

const validMessage = (value: ChapterChatMessage | undefined) =>
  Boolean(value) &&
  positiveInt(value!.id) &&
  typeof value!.message === 'string' &&
  typeof value!.answer === 'string' &&
  Boolean(value!.answer.trim()) &&
  isDate(value!.createdAt);

const toConversation = ({ id, bookId, chapterId, createdAt }: ConversationDto): ChapterChatConversation =>
  ({ id, bookId, chapterId, createdAt });
const toMessage = ({ id, message, answer, createdAt }: ChapterChatMessage): ChapterChatMessage =>
  ({ id, message, answer, createdAt });

const invalid = () => new ChapterChatError('invalidResponse');

/** Repository cho một chương, gắn token của phiên lúc mở chat. */
export function createChapterChatService(scope: ChapterChatScope, token: string): ChapterChatRepository {
  if (!positiveInt(scope.bookId) || !positiveInt(scope.chapterId) || !token) throw invalid();
  const headers = { Authorization: `Bearer ${token}` };
  const conversationsPath = `/customer/books/${scope.bookId}/chapters/${scope.chapterId}/chat/conversations`;
  const messagesPath = (id: number) => `/customer/chat/conversations/${id}/messages`;

  const call = async <T>(request: () => Promise<{ data: ApiResponse<T> }>): Promise<T> => {
    try {
      const { data } = await request();
      if (data?.code !== 2000) throw new ChapterChatError(chapterChatFailureOf(undefined, data?.code));
      return data.data;
    } catch (error) {
      if (error instanceof ChapterChatError) throw error;
      if (axios.isCancel(error)) throw error;
      if (axios.isAxiosError(error) && error.response) {
        const code = (error.response.data as { code?: unknown } | undefined)?.code;
        throw new ChapterChatError(chapterChatFailureOf(error.response.status, typeof code === 'number' ? code : undefined));
      }
      throw new ChapterChatError('connection');
    }
  };

  return {
    async conversations(signal) {
      const value = await call(() => apiClient.get<ApiResponse<ConversationDto[]>>(conversationsPath,
        { headers, signal, timeout: READ_TIMEOUT_MS }));
      if (!Array.isArray(value) || !value.every((item) => validConversation(item, scope))) throw invalid();
      return value.map(toConversation);
    },
    async create(signal) {
      const value = await call(() => apiClient.post<ApiResponse<ConversationDto>>(conversationsPath, {},
        { headers, signal, timeout: READ_TIMEOUT_MS }));
      if (!validConversation(value, scope)) throw invalid();
      return toConversation(value);
    },
    async messages(id, signal) {
      if (!positiveInt(id)) throw invalid();
      const value = await call(() => apiClient.get<ApiResponse<ChapterChatMessage[]>>(messagesPath(id),
        { headers, signal, timeout: READ_TIMEOUT_MS }));
      if (!Array.isArray(value) || !value.every(validMessage)) throw invalid();
      return value.map(toMessage);
    },
    async send(id, message, signal) {
      if (!positiveInt(id) || !isValidChapterChatQuestion(message)) throw invalid();
      const question = message.trim();
      const value = await call(() => apiClient.post<ApiResponse<ChapterChatMessage>>(messagesPath(id), { message: question },
        { headers, signal, timeout: SEND_TIMEOUT_MS }));
      if (!validMessage(value) || value.message !== question) throw invalid();
      return toMessage(value);
    },
  };
}
