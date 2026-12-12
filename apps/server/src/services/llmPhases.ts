/**
 * llmPhases — hồ sơ (profile) cho từng PHA của pipeline.
 *
 * Kiến trúc 1-model (Bonsai 2.5 27B): cùng một model, nhưng mỗi pha dùng
 * system prompt + sampling params khác nhau để "đóng vai" phù hợp:
 *
 *   planning  → biên tập viên/kiến trúc sư truyện (reasoning sâu, JSON chặt)
 *   writing   → tiểu thuyết gia (giàu hình ảnh, chống lặp, chỉ tiếng Việt)
 *   summarize → người tóm tắt trung thực (ngắn, không bịa)
 *   review    → biên tập viên khắt khe (JSON rubric, chấm lỗi)
 *
 * Mọi profile đều cấm tiếng Anh trong phần nội dung cuối — đây là "hardness" mềm;
 * lớp chặn cứng nằm ở validators (V7.1) + AI review (V7.4).
 */
import type { ChatMessage } from './llmClient.js';

export type LlmPhase = 'planning' | 'writing' | 'summarize' | 'review';

export interface PhaseProfile {
  name: LlmPhase;
  /** System prompt cố định của pha. */
  system: string;
  temperature: number;
  topP: number;
  topK: number;
  minP: number;
  presencePenalty: number;
  /** reasoning effort gửi cho chat template ('medium' | 'xhigh' | ...). */
  reasoningEffort: string;
  maxTokens: number;
}

/** Câu nhắc chống lẫn tiếng Anh, dùng chung cho mọi pha sinh nội dung. */
const VIETNAMESE_ONLY =
  'TUYỆT ĐỐI chỉ dùng tiếng Việt trong nội dung trả về. Không viết tiếng Anh, ' +
  'không giải thích, không suy luận, không liệt kê ghi chú — chỉ trả về đúng phần nội dung được yêu cầu.';

export const PHASE_PROFILES: Record<LlmPhase, PhaseProfile> = {
  planning: {
    name: 'planning',
    system:
      'Bạn là biên tập viên và kiến trúc sư cốt truyện chuyên nghiệp cho truyện tiếng Việt. ' +
      'Bạn lập dàn ý mạch lạc, logic, bám sát thể loại và diễn biến trước đó. ' +
      VIETNAMESE_ONLY +
      ' Khi được yêu cầu JSON, chỉ trả về JSON hợp lệ, không bọc markdown, không thêm chữ nào ngoài JSON.',
    temperature: 0.7,
    topP: 0.8,
    topK: 20,
    minP: 0,
    presencePenalty: 1.2,
    reasoningEffort: 'xhigh',
    // Bonsai thinking mode: reasoning an 1500-2200 token -> can du ngan sach moi con noi dung.
    maxTokens: 3072,
  },

  writing: {
    name: 'writing',
    system:
      'Bạn là một tiểu thuyết gia tài năng viết truyện bằng tiếng Việt. ' +
      'Văn phong sống động, giàu hình ảnh, nhịp điệu tự nhiên, hội thoại có hồn và cá tính nhân vật rõ nét. ' +
      'Miêu tả bằng hành động và cảm giác thay vì kể lể; tránh sáo rỗng và lặp từ. ' +
      VIETNAMESE_ONLY +
      ' Chỉ viết phần nội dung truyện, không viết tiêu đề, không đánh số cảnh, không ghi chú.',
    temperature: 0.75,
    topP: 0.8,
    topK: 20,
    minP: 0,
    presencePenalty: 1.5,
    reasoningEffort: 'medium',
    maxTokens: 3072,
  },

  summarize: {
    name: 'summarize',
    system:
      'Bạn là người tóm tắt trung thực và súc tích. Tóm tắt đúng sự kiện đã xảy ra trong đoạn truyện, ' +
      'giữ tên nhân vật và chi tiết quan trọng, không thêm tình tiết mới, không bình luận. ' +
      VIETNAMESE_ONLY,
    temperature: 0.4,
    topP: 0.8,
    topK: 20,
    minP: 0,
    presencePenalty: 1.0,
    reasoningEffort: 'medium',
    maxTokens: 512,
  },

  review: {
    name: 'review',
    system:
      'Bạn là biên tập viên khắt khe. Chấm chất lượng chương truyện tiếng Việt theo rubric và ' +
      'trả về JSON đúng schema được yêu cầu, không thêm chữ ngoài JSON. ' +
      'Tiêu chí: ngữ pháp tiếng Việt, không lẫn tiếng Anh, mạch lạc, bám dàn ý, văn phong, ' +
      'không lặp câu/đoạn, có diễn biến. ' +
      VIETNAMESE_ONLY,
    temperature: 0.3,
    topP: 0.8,
    topK: 20,
    minP: 0,
    presencePenalty: 1.0,
    reasoningEffort: 'xhigh',
    maxTokens: 1536,
  },
};

/** Áp profile vào GenerateOptions (không ghi đè field caller đã truyền). */
export function samplingFor(phase: LlmPhase): {
  temperature: number;
  topP: number;
  topK: number;
  minP: number;
  presencePenalty: number;
  reasoningEffort: string;
  maxTokens: number;
} {
  const p = PHASE_PROFILES[phase];
  return {
    temperature: p.temperature,
    topP: p.topP,
    topK: p.topK,
    minP: p.minP,
    presencePenalty: p.presencePenalty,
    reasoningEffort: p.reasoningEffort,
    maxTokens: p.maxTokens,
  };
}

/** Ghép system prompt của pha + nội dung user thành messages chuẩn. */
export function phaseMessages(phase: LlmPhase, userContent: string, extraSystem?: string): ChatMessage[] {
  const system = extraSystem
    ? `${PHASE_PROFILES[phase].system}\n\n${extraSystem}`
    : PHASE_PROFILES[phase].system;
  return [
    { role: 'system', content: system },
    { role: 'user', content: userContent },
  ];
}
