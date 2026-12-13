export type ReaderTextMark = { type?: string };
export type ReaderTextNode = {
  type?: string;
  text?: string;
  marks?: ReaderTextMark[];
};

export type ReaderBlock =
  | { type: "title"; text: string }
  | { type: "paragraph"; align?: string; content: ReaderTextNode[] }
  | { type: "image"; src?: string; caption?: string }
  | { type: "table"; rows: string[][]; headerRows: number; caption?: string };

/** Thông số typography dùng chung giữa thuật toán chia trang và giao diện trình đọc. */
export const READER_METRICS = {
  bodyFontSize: 15,
  bodyLineHeight: 24,
  paragraphGap: 11,
  titleFontSize: 19,
  titleLineHeight: 27,
  titleGap: 14,
  imageMaxHeight: 220,
  imageBlockChrome: 40,
  captionHeight: 26,
  tableRowHeight: 34,
  tableChrome: 32,
} as const;

// Kích thước trang chuẩn cố định dùng chung giữa Mobile và Web để số trang và nội dung từng trang khớp 100%.
// Giữ đồng bộ với DA_Frontend/src/presentation/utils/customer/chapterReader.ts.
const CANONICAL_PAGE_WIDTH = 396;
const CANONICAL_PAGE_HEIGHT = 740;
// Đo thực tế font 15 tiếng Việt trên iOS/Android (~6.7px/ký tự); dùng 7.0px + đệm 4% để chữ đầy khung mà không cắt dòng.
const AVG_BODY_CHAR_WIDTH = 7.0;
const AVG_TITLE_CHAR_WIDTH = 9.2;
const HEIGHT_SAFETY_RATIO = 0.96;

type RawBlock = {
  type?: string;
  attrs?: {
    textAlign?: string;
    src?: string;
    caption?: string;
    rows?: unknown;
    headerRows?: number;
  };
  content?: ReaderTextNode[];
};

/** Parse chuỗi TipTap JSON từ backend thành danh sách block sạch để hiển thị/chia trang. */
export function parseChapterBlocks(raw: string): ReaderBlock[] {
  if (!raw.trim()) return [];
  let parsed: { content?: unknown };
  try {
    parsed = JSON.parse(raw) as { content?: unknown };
  } catch {
    return [];
  }
  if (!Array.isArray(parsed?.content)) return [];

  const blocks: ReaderBlock[] = [];
  for (const block of parsed.content as RawBlock[]) {
    switch (block.type) {
      case "paragraph": {
        const nodes = Array.isArray(block.content) ? block.content : [];
        if (!nodes.some((node) => (node.text ?? "").trim().length > 0))
          continue;
        blocks.push({
          type: "paragraph",
          align: block.attrs?.textAlign,
          content: nodes,
        });
        break;
      }
      case "image":
        blocks.push({
          type: "image",
          src: block.attrs?.src,
          caption: block.attrs?.caption?.trim() || undefined,
        });
        break;
      case "table": {
        const rawRows = Array.isArray(block.attrs?.rows)
          ? block.attrs.rows.filter((row): row is unknown[] =>
              Array.isArray(row),
            )
          : [];
        if (rawRows.length === 0) continue;
        const colCount = Math.max(...rawRows.map((row) => row.length));
        if (colCount === 0) continue;
        const rows = rawRows.map((row) =>
          Array.from({ length: colCount }, (_, col) => String(row[col] ?? "")),
        );
        const headerRows = Math.max(
          0,
          Math.min(Number(block.attrs?.headerRows) || 0, rows.length),
        );
        blocks.push({
          type: "table",
          rows,
          headerRows,
          caption: block.attrs?.caption?.trim() || undefined,
        });
        break;
      }
      default:
        break;
    }
  }
  return blocks;
}

const concatNodes = (nodes: ReaderTextNode[]) =>
  nodes.map((node) => node.text ?? "").join("");

/** Đếm số dòng thực tế sau khi ngắt theo từ (tôn trọng cả ký tự xuống dòng). */
function countWrappedLines(text: string, charsPerLine: number): number {
  let lines = 0;
  for (const hardLine of text.split("\n")) {
    const words = hardLine.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines += 1;
      continue;
    }
    let lineLen = 0;
    lines += 1;
    for (const word of words) {
      if (lineLen === 0) {
        lineLen = word.length;
      } else if (lineLen + 1 + word.length <= charsPerLine) {
        lineLen += 1 + word.length;
      } else {
        lines += 1;
        lineLen = word.length;
      }
      while (lineLen > charsPerLine) {
        lines += 1;
        lineLen -= charsPerLine;
      }
    }
  }
  return Math.max(1, lines);
}

/** Tìm vị trí cắt chuỗi tại ranh giới từ sao cho phần đầu vừa tối đa `maxLines` dòng. */
function findWordSplitOffset(
  text: string,
  charsPerLine: number,
  maxLines: number,
): number {
  let line = 1;
  let lineLen = 0;
  let lastValidEnd = 0;
  let i = 0;

  while (i < text.length) {
    if (text[i] === "\n") {
      lastValidEnd = i + 1;
      line += 1;
      lineLen = 0;
      i += 1;
      if (line > maxLines) return lastValidEnd;
      continue;
    }
    if (/\s/.test(text[i])) {
      i += 1;
      continue;
    }
    const wordStart = i;
    while (i < text.length && !/\s/.test(text[i])) i += 1;
    const wordLen = i - wordStart;

    let nextLine = line;
    let nextLineLen = lineLen;
    if (nextLineLen === 0) {
      nextLineLen = wordLen;
    } else if (nextLineLen + 1 + wordLen <= charsPerLine) {
      nextLineLen += 1 + wordLen;
    } else {
      nextLine += 1;
      nextLineLen = wordLen;
    }
    while (nextLineLen > charsPerLine) {
      nextLine += 1;
      nextLineLen -= charsPerLine;
    }

    if (nextLine > maxLines) {
      return lastValidEnd;
    }
    line = nextLine;
    lineLen = nextLineLen;
    lastValidEnd = i;
  }
  return text.length;
}

/** Cắt mảng TextNode tại `offset` ký tự mà vẫn giữ nguyên định dạng bold/italic/underline. */
function sliceTextNodes(
  nodes: ReaderTextNode[],
  offset: number,
): [ReaderTextNode[], ReaderTextNode[]] {
  const head: ReaderTextNode[] = [];
  const tail: ReaderTextNode[] = [];
  let cursor = 0;

  for (const node of nodes) {
    const text = node.text ?? "";
    const nextCursor = cursor + text.length;
    if (nextCursor <= offset) {
      head.push(node);
    } else if (cursor >= offset) {
      tail.push(node);
    } else {
      const cut = offset - cursor;
      const leftText = text.slice(0, cut).trimEnd();
      const rightText = text.slice(cut).trimStart();
      if (leftText) head.push({ ...node, text: leftText });
      if (rightText) tail.push({ ...node, text: rightText });
    }
    cursor = nextCursor;
  }

  // Bỏ khoảng trắng thừa ở đầu phần sau khi tách sang trang mới
  while (tail.length > 0) {
    const first = tail[0];
    const trimmed = (first.text ?? "").trimStart();
    if (!trimmed) {
      tail.shift();
    } else {
      tail[0] = { ...first, text: trimmed };
      break;
    }
  }
  return [head, tail];
}

/**
 * Chia toàn bộ block của chương thành từng trang theo kích thước chuẩn cố định,
 * đảm bảo tổng số trang và nội dung từng trang giống nhau 100% giữa Mobile và Web.
 */
export function paginateChapterBlocks(
  blocks: ReaderBlock[],
  chapterTitle: string,
): ReaderBlock[][] {
  const usableWidth = CANONICAL_PAGE_WIDTH;
  const usableHeight = Math.floor(CANONICAL_PAGE_HEIGHT * HEIGHT_SAFETY_RATIO);
  const bodyCharsPerLine = Math.max(
    20,
    Math.floor(usableWidth / AVG_BODY_CHAR_WIDTH),
  );
  const titleCharsPerLine = Math.max(
    14,
    Math.floor(usableWidth / AVG_TITLE_CHAR_WIDTH),
  );

  const pages: ReaderBlock[][] = [];
  let current: ReaderBlock[] = [];
  let usedHeight = 0;

  const flush = () => {
    if (current.length > 0) {
      pages.push(current);
      current = [];
      usedHeight = 0;
    }
  };

  const titleLines = countWrappedLines(chapterTitle, titleCharsPerLine);
  const titleHeight =
    titleLines * READER_METRICS.titleLineHeight + READER_METRICS.titleGap;
  current.push({ type: "title", text: chapterTitle });
  usedHeight += titleHeight;

  for (const block of blocks) {
    if (block.type === "image") {
      const height =
        READER_METRICS.imageMaxHeight +
        READER_METRICS.imageBlockChrome +
        (block.caption ? READER_METRICS.captionHeight : 0);
      if (current.length > 0 && usedHeight + height > usableHeight) flush();
      current.push(block);
      usedHeight += height;
      continue;
    }

    if (block.type === "table") {
      const height =
        block.rows.length * READER_METRICS.tableRowHeight +
        READER_METRICS.tableChrome +
        (block.caption ? READER_METRICS.captionHeight : 0);
      if (current.length > 0 && usedHeight + height > usableHeight) flush();
      current.push(block);
      usedHeight += height;
      continue;
    }

    if (block.type === "paragraph") {
      let remainingNodes = block.content;
      while (remainingNodes.length > 0) {
        const text = concatNodes(remainingNodes);
        if (!text.trim()) break;
        const lines = countWrappedLines(text, bodyCharsPerLine);
        const fullHeight =
          lines * READER_METRICS.bodyLineHeight + READER_METRICS.paragraphGap;

        if (usedHeight + fullHeight <= usableHeight) {
          current.push({ ...block, content: remainingNodes });
          usedHeight += fullHeight;
          break;
        }

        const availableHeight = usableHeight - usedHeight;
        const maxLines = Math.floor(
          (availableHeight - READER_METRICS.paragraphGap) /
            READER_METRICS.bodyLineHeight,
        );

        // Nếu phần còn lại trên trang quá hẹp (< 2 dòng), đẩy cả đoạn sang trang sau để tránh dòng mồ côi
        if (current.length > 0 && maxLines < 2) {
          flush();
          continue;
        }

        const safeLines = Math.max(1, maxLines);
        let splitOffset = findWordSplitOffset(
          text,
          bodyCharsPerLine,
          safeLines,
        );
        if (splitOffset <= 0) {
          if (current.length > 0) {
            flush();
            continue;
          }
          // Một từ quá dài không vừa cả trang trống: cắt cứng theo số ký tự 1 dòng để tránh vòng lặp vô hạn
          splitOffset = Math.min(text.length, bodyCharsPerLine * safeLines);
        }

        if (splitOffset >= text.length) {
          current.push({ ...block, content: remainingNodes });
          usedHeight += fullHeight;
          break;
        }

        const [head, tail] = sliceTextNodes(remainingNodes, splitOffset);
        if (head.length > 0) {
          current.push({ ...block, content: head });
        }
        flush();
        remainingNodes = tail;
      }
    }
  }

  flush();
  return pages.length > 0 ? pages : [[{ type: "title", text: chapterTitle }]];
}
