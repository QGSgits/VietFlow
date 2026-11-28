(function initAppAI(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.AppAI = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, () => {
  const DEFAULT_MODELS = [
    { name: 'gemini-3.1-flash-lite', displayName: 'Gemini 3.1 Flash Lite (Mặc định)' },
    { name: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash' },
    { name: 'gemini-2.5-pro', displayName: 'Gemini 2.5 Pro' },
    { name: 'gemini-2.0-flash', displayName: 'Gemini 2.0 Flash' }
  ];

  const GENERIC_AI_ERROR = 'Đã xảy ra sự cố khi làm việc với Google AI Studio. Vui lòng thử lại sau ít phút.';

  function formatFriendlyAiError(status, rawMessage = '') {
    const msg = String(rawMessage || '').toLowerCase();

    if (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('load failed') ||
      msg.includes('aborterror') ||
      msg.includes('timed out')
    ) {
      return 'Không thể kết nối tới Google AI Studio. Vui lòng kiểm tra kết nối mạng và thử lại.';
    }

    if (
      status === 401 ||
      msg.includes('api_key_invalid') ||
      msg.includes('api key not valid') ||
      msg.includes('invalid api key') ||
      msg.includes('unauthenticated') ||
      (status === 403 && (msg.includes('api key') || msg.includes('permission_denied')))
    ) {
      return 'API Key không hợp lệ hoặc đã hết hiệu lực. Vui lòng kiểm tra lại key của bạn.';
    }

    if (
      status === 429 ||
      msg.includes('resource_exhausted') ||
      msg.includes('quota') ||
      msg.includes('rate limit') ||
      msg.includes('too many requests')
    ) {
      return 'API Key đã hết hạn mức hoặc tạm vượt giới hạn lượt dùng. Vui lòng đợi một lát rồi thử lại.';
    }

    if (
      status === 404 ||
      msg.includes('not_found') ||
      msg.includes('is not found') ||
      msg.includes('not supported for generatecontent')
    ) {
      return 'Mô hình AI đang chọn hiện không khả dụng với API Key này. Vui lòng chọn mô hình khác hoặc nhấn Kiểm tra lại.';
    }

    if (
      msg.includes('safety') ||
      msg.includes('prohibited_content') ||
      msg.includes('recitation') ||
      msg.includes('blocked')
    ) {
      return 'AI tạm từ chối xử lý nội dung này do bộ lọc an toàn. Bạn hãy thử điều chỉnh lại bản dịch.';
    }

    if (status === 403) {
      return 'API Key chưa có quyền truy cập dịch vụ này hoặc bị hạn chế khu vực.';
    }

    if (
      status === 500 ||
      status === 502 ||
      status === 503 ||
      status === 504 ||
      msg.includes('unavailable') ||
      msg.includes('overloaded')
    ) {
      return 'Dịch vụ Google AI Studio đang bận tạm thời. Vui lòng thử lại sau ít phút.';
    }

    return GENERIC_AI_ERROR;
  }

  function isGemini31FlashLite(model) {
    if (!model) return false;
    const name = String(model.name || '').toLowerCase();
    const display = String(model.displayName || '').toLowerCase().replace(/[-_\s]+/g, ' ');
    return name.includes('gemini-3.1-flash-lite') || display.includes('gemini 3.1 flash lite');
  }

  function findPreferredModel(models = []) {
    if (!Array.isArray(models) || models.length === 0) return null;
    const exact = models.find((m) => String(m.name || '').toLowerCase() === 'gemini-3.1-flash-lite');
    if (exact) return exact;
    return models.find((m) => isGemini31FlashLite(m)) || null;
  }

  function filterSupportedModels(rawModels = []) {
    const excludedTokens = ['embedding', 'imagen', 'veo', 'tts', 'aqa', 'robotics', 'native-audio', 'live'];
    const filtered = (rawModels || [])
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => ({
        name: String(m.name || '').replace(/^models\//, ''),
        displayName: String(m.displayName || m.name || '').replace(/^models\//, '')
      }))
      .filter((m) => {
        const lower = m.name.toLowerCase();
        return lower.includes('gemini') && !excludedTokens.some((tok) => lower.includes(tok));
      });

    filtered.sort((a, b) => {
      const aPref = isGemini31FlashLite(a) ? 0 : 1;
      const bPref = isGemini31FlashLite(b) ? 0 : 1;
      if (aPref !== bPref) return aPref - bPref;
      return a.name.localeCompare(b.name);
    });

    return filtered;
  }

  function extractJsonFromText(rawText) {
    if (!rawText || typeof rawText !== 'string') {
      throw new Error(GENERIC_AI_ERROR);
    }
    const trimmed = rawText.trim();
    try {
      return JSON.parse(trimmed);
    } catch {
      const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fenceMatch && fenceMatch[1]) {
        return JSON.parse(fenceMatch[1].trim());
      }
      const firstBrace = trimmed.indexOf('{');
      const lastBrace = trimmed.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      }
      throw new Error(GENERIC_AI_ERROR);
    }
  }

  function buildEvaluationPrompt(lesson, userTranslation) {
    const hintsText = (lesson.hints || [])
      .map((h) => `- "${h.vi}" -> "${h.en}" (${h.pos || ''})`)
      .join('\n');

    return `Bạn là một giảng viên tiếng Anh giàu kinh nghiệm và chuyên gia biên dịch Việt - Anh.
Hãy đánh giá chi tiết bản dịch tiếng Anh của học viên so với bài gốc tiếng Việt (trình độ mục tiêu: ${lesson.level}, dạng văn: ${lesson.style || 'Luyện dịch'}).

BÀI GỐC TIẾNG VIỆT:
"""
${lesson.vietnameseText}
"""

CÁC TỪ/CỤM TỪ GỢI Ý CỦA BÀI HỌC:
${hintsText || '(Không có)'}

BẢN DỊCH TIẾNG ANH CỦA HỌC VIÊN:
"""
${userTranslation}
"""

YÊU CẦU ĐÁNH GIÁ:
1. Đánh giá công tâm theo trình độ ${lesson.level}, nhận xét bằng tiếng Việt rõ ràng, khích lệ và thực tế.
2. Chấm điểm tổng thể (0-100) và 4 tiêu chí thành phần (0-100):
   - accuracy: Độ chính xác và đầy đủ ý nghĩa so với bản tiếng Việt
   - grammar: Ngữ pháp, thì động từ, cấu trúc câu
   - vocabulary: Cách dùng từ, collocation, độ tự nhiên và việc vận dụng các từ gợi ý
   - styleAndDialogue: Văn phong miêu tả/kể chuyện và sự tự nhiên của câu hội thoại (nếu có)
3. Liệt kê điểm làm tốt (strengths) và các lỗi hoặc chỗ diễn đạt chưa tự nhiên (issues) kèm trích dẫn câu/cụm từ gốc của học viên, gợi ý sửa và giải thích ngắn gọn bằng tiếng Việt.
4. Kiểm tra các từ gợi ý: từ nào học viên đã áp dụng tốt, từ nào chưa dùng hoặc dùng chưa chuẩn.
5. Cung cấp 2 phiên bản tham khảo:
   - correctedUserVersion: Phiên bản chỉnh sửa dựa sát câu văn của học viên cho chuẩn và tự nhiên hơn
   - modelVersion: Bản dịch mẫu tự nhiên đúng chuẩn trình độ ${lesson.level}

Trả về DUY NHẤT một JSON object hợp lệ theo cấu trúc sau (không kèm text ngoài JSON):
{
  "overallScore": 85,
  "cefrEstimated": "B1",
  "summary": "Nhận xét tổng quan ngắn gọn bằng tiếng Việt (2-3 câu).",
  "breakdown": {
    "accuracy": 88,
    "grammar": 82,
    "vocabulary": 85,
    "styleAndDialogue": 84
  },
  "strengths": ["Điểm mạnh 1...", "Điểm mạnh 2..."],
  "issues": [
    {
      "original": "Đoạn học viên viết chưa chuẩn",
      "suggestion": "Đoạn gợi ý sửa lại",
      "type": "grammar | vocabulary | meaning | style",
      "explanation": "Giải thích ngắn gọn bằng tiếng Việt"
    }
  ],
  "hintsCheck": [
    {
      "vi": "từ gợi ý",
      "used": true,
      "comment": "Nhận xét ngắn cách dùng"
    }
  ],
  "correctedUserVersion": "Toàn văn bản sửa lại từ bài của học viên...",
  "modelVersion": "Toàn văn bản dịch mẫu..."
}`;
  }

  async function readFriendlyApiError(response) {
    const rawText = await response.text().catch(() => '');
    let rawMsg = rawText;
    try {
      const errJson = rawText ? JSON.parse(rawText) : null;
      if (errJson?.error?.message) {
        rawMsg = errJson.error.message;
      }
    } catch {
      // Keep rawText for pattern matching only; never expose directly
    }
    return formatFriendlyAiError(response.status, rawMsg);
  }

  async function testGeminiApiKey(apiKey) {
    const cleanKey = (apiKey || '').trim();
    if (!cleanKey) {
      throw new Error('Vui lòng nhập Google AI Studio API Key.');
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`;
    let response;
    try {
      response = await fetch(endpoint);
    } catch (err) {
      throw new Error(formatFriendlyAiError(0, err?.message));
    }

    if (!response.ok) {
      throw new Error(await readFriendlyApiError(response));
    }

    const data = await response.json().catch(() => {
      throw new Error(GENERIC_AI_ERROR);
    });
    const models = filterSupportedModels(data.models || []);
    if (models.length === 0) {
      throw new Error('Không tìm thấy mô hình Gemini phù hợp cho API Key này.');
    }

    return {
      models,
      preferredModel: findPreferredModel(models)
    };
  }

  async function evaluateTranslation({ lesson, englishTranslation, apiKey, model }) {
    const cleanKey = (apiKey || '').trim();
    if (!cleanKey) {
      throw new Error('Chưa có Google AI Studio API Key. Hãy nhập key trong phần Cài đặt.');
    }

    const chosenModel = (model || 'gemini-3.1-flash-lite').replace(/^models\//, '');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosenModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const prompt = buildEvaluationPrompt(lesson, englishTranslation);

    const makeBody = (useJsonMime) => ({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        ...(useJsonMime ? { responseMimeType: 'application/json' } : {})
      }
    });

    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(makeBody(true))
      });

      if (response.status === 400) {
        const clonedText = await response.clone().text().catch(() => '');
        if (clonedText.includes('responseMimeType') || clonedText.includes('response_mime_type')) {
          response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(makeBody(false))
          });
        }
      }
    } catch (err) {
      throw new Error(formatFriendlyAiError(0, err?.message));
    }

    if (!response.ok) {
      throw new Error(await readFriendlyApiError(response));
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error(GENERIC_AI_ERROR);
    }

    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason) {
      throw new Error(formatFriendlyAiError(400, blockReason));
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const rawText = Array.isArray(parts) ? parts.map((p) => p.text || '').join('\n') : '';
    let evaluation;
    try {
      evaluation = extractJsonFromText(rawText);
    } catch {
      throw new Error(GENERIC_AI_ERROR);
    }

    return { model: chosenModel, evaluation };
  }

  return {
    DEFAULT_MODELS,
    GENERIC_AI_ERROR,
    formatFriendlyAiError,
    filterSupportedModels,
    findPreferredModel,
    extractJsonFromText,
    buildEvaluationPrompt,
    testGeminiApiKey,
    evaluateTranslation
  };
});
