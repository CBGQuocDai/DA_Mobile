import {
  MAX_CHAPTER_CHAT_QUESTION_LENGTH,
  type ChapterChatFailure,
} from '@/application/chapterChat/chapterChat.ports';

const messages: Record<ChapterChatFailure, string> = {
  sessionExpired: 'Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục hỏi AI.',
  forbidden: 'Mua sách để hỏi AI về chương này. Chương đầu được hỏi miễn phí.',
  unavailable: 'Sách hoặc chương hiện không khả dụng.',
  conversationMissing: 'Không tìm thấy cuộc trò chuyện. Bạn có thể bắt đầu cuộc trò chuyện mới.',
  contentInvalid: 'Nội dung chương hiện chưa hợp lệ để hỏi AI.',
  contentTooLong: 'Chương này quá dài để hỏi đáp trong phiên bản hiện tại.',
  contentEmpty: 'Chương này chưa có nội dung để hỏi AI.',
  emptyAnswer: 'AI chưa tạo được câu trả lời. Bạn thử hỏi cách khác nhé.',
  providerUnavailable: 'AI đang tạm thời không khả dụng. Bạn có thể thử lại sau.',
  invalidResponse: 'Dữ liệu hỏi đáp chưa hợp lệ. Vui lòng tải lại cuộc trò chuyện.',
  connection: 'Kết nối bị gián đoạn. Vui lòng thử lại.',
  invalidQuestion: `Câu hỏi cần từ 1 đến ${MAX_CHAPTER_CHAT_QUESTION_LENGTH} ký tự.`,
  unknown: 'Chưa kết nối được với trợ lý AI. Vui lòng thử lại.',
};

export const chapterChatErrorMessage = (failure: ChapterChatFailure) => messages[failure];

/** Lỗi khi tải dữ liệu (không phải khi gửi) thì nút "Thử lại" tải lại cuộc trò chuyện. */
export const canReloadChapterChat = (failure: ChapterChatFailure) =>
  failure === 'connection' || failure === 'invalidResponse' || failure === 'unknown' || failure === 'conversationMissing';

export const CHAPTER_CHAT_SUGGESTIONS = [
  'Tóm tắt nội dung chương này',
  'Ý chính của chương là gì?',
  'Giải thích các khái niệm khó trong chương',
] as const;

export type AnswerBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] };

/** Chia câu trả lời (markdown đơn giản của Gemini) thành đoạn và danh sách. */
export function parseChapterChatAnswer(text: string): AnswerBlock[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block): AnswerBlock => {
      const lines = block.split('\n');
      if (lines.every((line) => /^\s*[-*]\s+/.test(line)))
        return { type: 'list', ordered: false, items: lines.map((line) => line.replace(/^\s*[-*]\s+/, '')) };
      if (lines.every((line) => /^\s*\d+[.)]\s+/.test(line)))
        return { type: 'list', ordered: true, items: lines.map((line) => line.replace(/^\s*\d+[.)]\s+/, '')) };
      return { type: 'paragraph', text: block.replace(/^#{1,6}\s+/gm, '') };
    });
}

/** Tách **đậm** và `code` trong một dòng; phần còn lại là chữ thường. */
export function splitInlineMarks(text: string): { text: string; bold?: boolean; code?: boolean }[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .filter(Boolean)
    .map((part) =>
      part.startsWith('**') && part.endsWith('**') && part.length > 4
        ? { text: part.slice(2, -2), bold: true }
        : part.startsWith('`') && part.endsWith('`') && part.length > 2
          ? { text: part.slice(1, -1), code: true }
          : { text: part },
    );
}
