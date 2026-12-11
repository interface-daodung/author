/**
 * textUtils — xử lý text thô từ LLM trước khi lưu / hiển thị.
 *
 * Bài học BNS-04: Bonsai 2.5 27B chạy *thinking mode*, sinh phần suy luận nội bộ
 * (thường bằng tiếng Anh) bọc trong `[Start thinking]...[End thinking]`. Nếu không tách
 * bỏ, người đọc sẽ thấy tiếng Anh lẫn vào truyện. Toàn bộ output LLM PHẢI đi qua
 * `stripThinking()` trước khi lưu DB.
 */

/** Các cặp marker thinking trace (literal string), model có thể dùng nhiều kiểu. */
const THINKING_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['[Start thinking]', '[End thinking]'],
  ['[Thinking]', '[/Thinking]'],
  ['<|think|>', '<|/think|>'],
  ['<thinking>', '</thinking>'],
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Bỏ mọi thinking trace khỏi output.
 * - Xoá các block có đủ cặp mở/đóng.
 * - Nếu có marker mở nhưng thiếu marker đóng (model bị cắt token) → bỏ từ marker mở
 *   đến hết chuỗi, vì phần sau chắc chắn là suy luận nội bộ.
 * - Marker đóng lẻ (đầu ra bắt đầu giữa trace) → bỏ phần trước marker đóng.
 */
export function stripThinking(raw: string): string {
  if (!raw) return '';
  let text = raw;

  for (const [open, close] of THINKING_PAIRS) {
    const o = escapeRegExp(open);
    const c = escapeRegExp(close);
    // Cặp đóng đủ.
    text = text.replace(new RegExp(`${o}[\\s\\S]*?${c}`, 'gi'), '');
    // Mở mà thiếu đóng → bỏ tới hết.
    text = text.replace(new RegExp(`${o}[\\s\\S]*$`, 'gi'), '');
    // Đóng lẻ → bỏ phần đầu tới đóng.
    text = text.replace(new RegExp(`^[\\s\\S]*?${c}`, 'gi'), '');
  }

  // Dọn marker lẻ còn sót.
  text = text
    .replace(/\[\/?Start thinking\]/gi, '')
    .replace(/\[\/?Thinking\]/gi, '')
    .replace(/<\|?\/?think\|?>/gi, '')
    .replace(/<\/?thinking>/gi, '');

  return text.trim();
}

/**
 * Chuẩn hoá khoảng trắng: CRLF → LF, bỏ space cuối dòng, gộp >2 dòng trống, trim.
 * Giữ nguyên xuống dòng giữa các đoạn văn.
 */
export function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Làm sạch output cuối cùng từ LLM: bỏ thinking + chuẩn hoá khoảng trắng. */
export function cleanLlmOutput(raw: string): string {
  return normalizeWhitespace(stripThinking(raw));
}

/**
 * Đếm số từ. Tiếng Việt tách từ bằng khoảng trắng nên split(/\s+/) là đủ thống kê.
 */
export function countWords(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  return t.split(/\s+/).length;
}
