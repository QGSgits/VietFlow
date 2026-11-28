const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const AppUtils = require('../js/utils');
const AppStorage = require('../js/storage');
const AppAI = require('../js/ai');
const AppFeedback = require('../js/feedback');

const ROOT_DIR = path.resolve(__dirname, '..');

function createMockStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, val) {
      map.set(key, String(val));
    },
    removeItem(key) {
      map.delete(key);
    }
  };
}

test('curriculum config matches 100 lessons with 30% A2, 50% B1, 20% B2', () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data', 'lessons.json'), 'utf8'));
  assert.equal(data.curriculum.totalTarget, 100);
  const dist = data.curriculum.levelDistribution;
  assert.equal(dist.A2.target, 30);
  assert.equal(dist.B1.target, 50);
  assert.equal(dist.B2.target, 20);

  const topicTotals = data.topics.reduce(
    (acc, t) => ({
      A2: acc.A2 + t.targets.A2,
      B1: acc.B1 + t.targets.B1,
      B2: acc.B2 + t.targets.B2,
      total: acc.total + t.targets.total
    }),
    { A2: 0, B1: 0, B2: 0, total: 0 }
  );
  assert.deepEqual(topicTotals, { A2: 30, B1: 50, B2: 20, total: 100 });
});

test('all 100 lessons exist with 30% A2, 50% B1, 20% B2, ~150 Vietnamese words, dialogue, and hints', () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data', 'lessons.json'), 'utf8'));
  assert.equal(data.lessons.length, 100);

  const byLevel = { A2: 0, B1: 0, B2: 0 };
  const byTopic = {};
  let dialogueCount = 0;

  for (const lesson of data.lessons) {
    byLevel[lesson.level] = (byLevel[lesson.level] || 0) + 1;
    byTopic[lesson.topicId] = (byTopic[lesson.topicId] || 0) + 1;

    const words = AppUtils.countWords(lesson.vietnameseText);
    assert.ok(words >= 135 && words <= 165, `Lesson ${lesson.id}: expected ~150 words, got ${words}`);
    assert.ok(Array.isArray(lesson.hints) && lesson.hints.length >= 6, `Lesson ${lesson.id}: expected >= 6 hints`);
    assert.ok(lesson.referenceTranslation && lesson.referenceTranslation.trim().length > 0);

    if (lesson.vietnameseText.includes('“') && lesson.vietnameseText.includes('”')) {
      dialogueCount += 1;
    }
  }

  assert.deepEqual(byLevel, { A2: 30, B1: 50, B2: 20 });
  for (const topic of data.topics) {
    assert.equal(byTopic[topic.id], topic.targets.total, `Topic ${topic.id} count mismatch`);
  }
  assert.ok(dialogueCount >= 40);
});

test('GitHub Pages root structure uses relative paths and has no backend dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'vietflow');

  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('VietFlow'));
  assert.ok(indexHtml.includes('./logo.jpg'));
  assert.ok(indexHtml.includes('./styles/base.css'));
  assert.ok(indexHtml.includes('./styles/workspace.css'));
  assert.ok(indexHtml.includes('./styles/modals.css'));
  assert.ok(indexHtml.includes('./js/config.js'));
  assert.ok(indexHtml.includes('./js/utils.js'));
  assert.ok(indexHtml.includes('./js/spring.js'));
  assert.ok(indexHtml.includes('./js/storage.js'));
  assert.ok(indexHtml.includes('./js/ai.js'));
  assert.ok(indexHtml.includes('./js/feedback.js'));
  assert.ok(indexHtml.includes('./js/app.js'));
  assert.ok(indexHtml.includes('id="coachMarkModal"'));
  assert.ok(indexHtml.includes('id="coachMarkDontShowAgain"'));
  assert.ok(indexHtml.includes('id="coachMarkYoutubeBtn"'));
  assert.ok(indexHtml.includes('id="settingsYoutubeBtn"'));
  assert.ok(indexHtml.includes('id="modelDropdownBtn"'));
  assert.ok(indexHtml.includes('id="modelMenuPopup"'));
  assert.ok(indexHtml.includes('>Kiểm tra</button>'));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, '.nojekyll')));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, 'logo.jpg')));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, 'styles', 'base.css')));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, 'styles', 'workspace.css')));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, 'styles', 'modals.css')));
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'server.js')), false);
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'public')), false);
});

test('AppAI parses fenced/raw JSON, auto-selects Gemini 3.1 Flash Lite, and maps friendly errors', () => {
  const fenced = '```json\n{"overallScore": 88, "summary": "Tốt"}\n```';
  const parsed = AppAI.extractJsonFromText(fenced);
  assert.equal(parsed.overallScore, 88);
  assert.equal(parsed.summary, 'Tốt');

  const filtered = AppAI.filterSupportedModels([
    { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
    { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
    {
      name: 'models/gemini-3.1-flash-lite-preview',
      displayName: 'Gemini 3.1 Flash Lite',
      supportedGenerationMethods: ['generateContent']
    },
    { name: 'models/imagen-3.0-generate-002', supportedGenerationMethods: ['generateContent'] }
  ]);
  assert.equal(filtered.length, 2);
  assert.equal(filtered[0].name, 'gemini-3.1-flash-lite-preview');

  const preferred = AppAI.findPreferredModel(filtered);
  assert.equal(preferred.name, 'gemini-3.1-flash-lite-preview');

  assert.match(AppAI.formatFriendlyAiError(400, 'API key not valid'), /API Key không hợp lệ/);
  assert.match(AppAI.formatFriendlyAiError(429, 'Quota exceeded'), /hết hạn mức|giới hạn/);
  assert.match(AppAI.formatFriendlyAiError(0, 'Failed to fetch'), /kết nối mạng/);
  assert.match(AppAI.formatFriendlyAiError(404, 'models/x is not found'), /không khả dụng/);
  assert.equal(
    AppAI.formatFriendlyAiError(418, 'Internal protobuf serialization stacktrace xyz'),
    AppAI.GENERIC_AI_ERROR
  );

  const store = createMockStorage();
  assert.equal(AppStorage.shouldShowCoachMark(store), true);
  AppStorage.setHideCoachMark(true, store);
  assert.equal(AppStorage.shouldShowCoachMark(store), false);
  AppStorage.setHideCoachMark(false, store);
  assert.equal(AppStorage.shouldShowCoachMark(store), true);
});

test('AppStorage saves, evaluates, merges progress, and deletes records in localStorage', () => {
  const store = createMockStorage();
  const lesson = {
    id: 'b1-daily-001',
    topicId: 'daily-life',
    level: 'B1',
    title: 'Sample Lesson',
    vietnameseText: 'Xin chào buổi sáng tốt lành.'
  };

  const draft = AppStorage.saveLessonRecord(
    { lesson, englishTranslation: 'Good morning.', status: 'draft', recordAttempt: true },
    store
  );
  assert.equal(draft.attempts.length, 1);
  assert.equal(draft.attempts[0].status, 'draft');

  const evaluated = AppStorage.saveLessonRecord(
    {
      lesson,
      englishTranslation: 'Good morning everyone.',
      status: 'evaluated',
      model: 'gemini-2.5-flash',
      evaluation: { overallScore: 91 },
      recordAttempt: true
    },
    store
  );
  assert.equal(evaluated.attempts.length, 2);
  assert.equal(evaluated.bestScore, 91);

  const merged = AppStorage.attachProgressToLessons({ lessons: [lesson] }, store);
  assert.equal(merged.lessons[0].translationState.bestScore, 91);
  assert.equal(merged.lessons[0].translationState.attemptCount, 2);

  const afterDraftClear = AppStorage.deleteLessonRecord('b1-daily-001', { scope: 'drafts' }, store);
  assert.equal(afterDraftClear.deleted, true);
  assert.equal(afterDraftClear.record.attempts.length, 1);
  assert.equal(afterDraftClear.record.attempts[0].status, 'evaluated');

  const afterDeleteAll = AppStorage.deleteLessonRecord('b1-daily-001', { scope: 'all' }, store);
  assert.equal(afterDeleteAll.deleted, true);
  assert.equal(afterDeleteAll.record, null);
});

test('AppFeedback validates payload, respects honeypot, and posts Base64 images to Apps Script endpoint', async () => {
  const store = createMockStorage();
  const config = {
    feedbackEndpoint: 'https://script.google.com/macros/s/demo/exec',
    feedbackMaxImages: 2,
    feedbackCooldownMs: 45000
  };

  let capturedRequest = null;
  const mockFetch = async (url, init) => {
    capturedRequest = { url, init };
    return {
      ok: true,
      async text() {
        return JSON.stringify({ ok: true, imageCount: 1 });
      }
    };
  };

  await assert.rejects(
    () => AppFeedback.submitFeedback({ message: 'hi' }, { fetchFn: mockFetch, config, store }),
    /5 đến 1500 ký tự/
  );

  const botResult = await AppFeedback.submitFeedback(
    { message: 'spam message here', website: 'http://spam.example' },
    { fetchFn: mockFetch, config, store }
  );
  assert.equal(botResult.ignored, true);
  assert.equal(capturedRequest, null);

  const okResult = await AppFeedback.submitFeedback(
    {
      type: 'lesson_bug',
      typeLabel: 'Báo lỗi bài học',
      message: 'Từ gợi ý bị thiếu nghĩa trong bài A2.',
      contact: 'learner@example.com',
      context: { lessonId: 'a2-daily-001', level: 'A2' },
      images: [{ name: 'bug.jpg', mimeType: 'image/jpeg', base64: 'ZmFrZQ==' }]
    },
    { fetchFn: mockFetch, config, store }
  );
  assert.equal(okResult.ok, true);
  assert.equal(capturedRequest.url, config.feedbackEndpoint);
  assert.equal(capturedRequest.init.headers['Content-Type'], 'text/plain;charset=utf-8');

  const sentBody = JSON.parse(capturedRequest.init.body);
  assert.equal(sentBody.images.length, 1);
  assert.equal(sentBody.context.lessonId, 'a2-daily-001');

  await assert.rejects(
    () => AppFeedback.submitFeedback({ message: 'Gửi tiếp lần 2 ngay lập tức' }, { fetchFn: mockFetch, config, store }),
    /Vui lòng đợi/
  );
});
