import { ChapterChatError, type ChapterChatRepository, type ChapterChatScope } from '@/application/chapterChat/chapterChat.ports';
import { createChapterChat } from '@/application/chapterChat/createChapterChat';
import { createChapterChatService } from '@/infrastructure/api/services/chapterChat.service';
import { customerAuth } from './customerAuth';

/** Phiên hết hạn trong lúc chat thì xóa đúng phiên đã mở chat, không đụng phiên mới đăng nhập. */
const expireOnSessionError = (repository: ChapterChatRepository, token: string): ChapterChatRepository => {
  const guard = <T>(run: () => Promise<T>) => run().catch((error: unknown) => {
    if (error instanceof ChapterChatError && error.kind === 'sessionExpired') customerAuth.expireSession(token);
    throw error;
  });
  return {
    conversations: (signal) => guard(() => repository.conversations(signal)),
    create: (signal) => guard(() => repository.create(signal)),
    messages: (id, signal) => guard(() => repository.messages(id, signal)),
    send: (id, message, signal) => guard(() => repository.send(id, message, signal)),
  };
};

export const chapterChat = {
  create: (scope: ChapterChatScope, token: string) =>
    createChapterChat(expireOnSessionError(createChapterChatService(scope, token), token)),
};
