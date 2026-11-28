const { countWords, escapeHtml, formatDate, getLevelClass } = window.AppUtils;
const {
  createSpringRunner,
  triggerElasticBounce,
  syncLiquidIndicator,
  bindNavHoverGlide,
  attachElasticMenu,
  openModalWithSpring,
  closeModalWithSpring
} = window.AppSpring;
const AppStorage = window.AppStorage;
const AppAI = window.AppAI;
const AppFeedback = window.AppFeedback;

const initialSettings = AppStorage.readAiSettings();

const state = {
  lessonsData: null,
  curriculum: null,
  topics: [],
  lessons: [],
  activeTopicId: 'ALL',
  activeLevel: 'ALL',
  activeStatus: 'ALL',
  searchQuery: '',
  selectedLessonId: null,
  currentRecord: null,
  currentEvaluation: null,
  activeVersionTab: 'corrected',
  hintsVisible: true,
  showingReference: false,
  apiKey: initialSettings.apiKey,
  model: initialSettings.model,
  availableModels: initialSettings.availableModels,
  feedbackType: 'suggestion',
  feedbackTypeLabel: 'Góp ý',
  feedbackImages: []
};

const el = {};

function cacheElements() {
  const ids = [
    'lessonPickerBtn', 'lessonPickerLevelBadge', 'lessonPickerTitle',
    'lessonPickerModal', 'closeLessonPickerBtn', 'lessonPickerCountBadge',
    'feedbackBtn', 'settingsBtn', 'keyStatusDot',
    'topicTabsShell', 'topicTabs', 'topicScrollLeftBtn', 'topicScrollRightBtn',
    'levelFilters', 'statusDropdown', 'statusDropdownBtn', 'statusDropdownLabel',
    'statusMenuPopup', 'searchInput', 'lessonStrip',
    'workspaceSection', 'lessonMeta', 'lessonTitle', 'sourceWordBadge',
    'vietnameseContent', 'inlineHintPopup', 'inlineHintVi', 'inlineHintPos',
    'inlineHintEn', 'inlineHintNote', 'inlineHintInsertBtn',
    'toggleHintsBtn', 'hintsWrap', 'quickHintsList', 'hintsDetailBtn',
    'hintsDetailPopup', 'hintsList', 'toggleRefBtn',
    'translationWordBadge', 'translationInput', 'saveStatusText',
    'saveDraftBtn', 'evaluateBtn', 'alertBox',
    'evaluationPanel', 'overallScoreCircle', 'cefrBadge', 'evalModelMeta',
    'evalSummary', 'evalBreakdown', 'evalStrengths', 'evalHintsCheck',
    'evalIssues', 'evalVersionContent', 'clearDraftsBtn', 'attemptCountBadge',
    'historyList', 'settingsModal', 'closeSettingsBtn', 'settingsYoutubeBtn', 'apiKeyInput',
    'toggleKeyVisBtn', 'modelDropdown', 'modelDropdownBtn', 'modelDropdownLabel',
    'modelMenuPopup', 'testKeyBtn', 'settingsFeedback',
    'saveSettingsBtn', 'coachMarkModal', 'closeCoachMarkBtn', 'coachMarkYoutubeBtn',
    'coachMarkDontShowAgain', 'confirmCoachMarkBtn',
    'feedbackModal', 'closeFeedbackBtn',
    'feedbackTypeGroup', 'feedbackIncludeContext', 'feedbackContextLabel',
    'feedbackCharCount', 'feedbackMessage', 'feedbackImageInput',
    'feedbackPickImageBtn', 'feedbackImagePreviews', 'feedbackContact',
    'feedbackWebsite', 'feedbackAlert', 'submitFeedbackBtn'
  ];
  for (const id of ids) {
    el[id] = document.getElementById(id);
  }
}

let alertHideTimer = null;

function showAlert(message, type = 'info', durationMs = 2000) {
  if (!el.alertBox) return;
  if (alertHideTimer) {
    clearTimeout(alertHideTimer);
    alertHideTimer = null;
  }
  el.alertBox.textContent = message;
  el.alertBox.title = message;
  el.alertBox.className = `alert topbar-alert alert-${type}`;
  el.alertBox.classList.remove('hidden');
  triggerElasticBounce(el.alertBox, { burst: 1.24, stiffness: 0.14, damping: 0.72, squeeze: 1.2 });

  if (durationMs > 0) {
    alertHideTimer = setTimeout(() => {
      hideAlert();
    }, durationMs);
  }
}

function hideAlert() {
  if (alertHideTimer) {
    clearTimeout(alertHideTimer);
    alertHideTimer = null;
  }
  el.alertBox?.classList.add('hidden');
}

function getElementDocumentTop(node) {
  let top = 0;
  let curr = node;
  while (curr) {
    top += curr.offsetTop || 0;
    curr = curr.offsetParent;
  }
  return top;
}

function scrollToEvaluationPanel() {
  const panel = el.evaluationPanel;
  if (!panel || panel.classList.contains('hidden')) return;
  requestAnimationFrame(() => {
    const topbar = document.querySelector('.topbar');
    const topbarHeight = topbar ? topbar.getBoundingClientRect().height : 0;
    const panelTop = getElementDocumentTop(panel);
    const targetY = Math.max(0, Math.round(panelTop - topbarHeight));
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  });
}

function updateKeyIndicator() {
  const configured = Boolean(state.apiKey.trim());
  el.keyStatusDot.className = `dot ${configured ? 'dot-ok' : 'dot-warn'}`;
  const modelLabel = state.model || 'gemini-3.1-flash-lite';
  const statusLabel = configured ? 'Đã kết nối' : 'Chưa có API key';
  if (el.settingsBtn) {
    const label = `Cài đặt Google AI Studio (${statusLabel} • ${modelLabel})`;
    el.settingsBtn.title = label;
    el.settingsBtn.setAttribute('aria-label', label);
  }
}

function formatModelOptionLabel(model) {
  if (!model) return '';
  if (model.displayName && model.displayName !== model.name) {
    return `${model.name} (${model.displayName})`;
  }
  return model.name;
}

function populateModelSelect(selectedModel = state.model) {
  const sourceModels =
    Array.isArray(state.availableModels) && state.availableModels.length > 0
      ? state.availableModels
      : AppAI.DEFAULT_MODELS;

  const seen = new Set();
  const merged = [];
  for (const m of sourceModels) {
    if (m && m.name && !seen.has(m.name)) {
      seen.add(m.name);
      merged.push(m);
    }
  }
  if (selectedModel && !seen.has(selectedModel)) {
    merged.unshift({ name: selectedModel, displayName: 'Model đã chọn' });
  }

  const activeModel = merged.find((m) => m.name === selectedModel) || merged[0];
  const activeValue = activeModel?.name || selectedModel;

  if (el.modelMenuPopup) {
    el.modelMenuPopup.innerHTML = merged
      .map((m) => {
        const displayLabel = formatModelOptionLabel(m);
        const isActive = m.name === activeValue;
        return `
          <li
            class="elastic-menu-item ${isActive ? 'active' : ''}"
            role="option"
            aria-selected="${isActive ? 'true' : 'false'}"
            data-value="${escapeHtml(m.name)}"
            data-label="${escapeHtml(displayLabel)}"
            title="${escapeHtml(displayLabel)}"
          >
            <span class="elastic-item-dot"></span>
            <span class="model-menu-item-text">${escapeHtml(displayLabel)}</span>
          </li>
        `;
      })
      .join('');
  }

  if (el.modelDropdownLabel && activeModel) {
    const label = formatModelOptionLabel(activeModel);
    el.modelDropdownLabel.textContent = label;
    el.modelDropdownLabel.title = label;
  }
}

function persistAiSettings() {
  updateKeyIndicator();
  AppStorage.saveAiSettings({
    apiKey: state.apiKey,
    model: state.model,
    availableModels: state.availableModels
  });
}

function getFilteredLessons() {
  return state.lessons.filter((lesson) => {
    if (state.activeTopicId !== 'ALL' && lesson.topicId !== state.activeTopicId) return false;
    if (state.activeLevel !== 'ALL' && lesson.level !== state.activeLevel) return false;
    if (state.activeStatus === 'UNTRANSLATED') {
      const done = lesson.translationState && (lesson.translationState.hasDraft || lesson.translationState.attemptCount > 0);
      if (done) return false;
    }
    if (state.activeStatus === 'TRANSLATED') {
      const done = lesson.translationState && (lesson.translationState.hasDraft || lesson.translationState.attemptCount > 0);
      if (!done) return false;
    }
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      if (!lesson.title.toLowerCase().includes(q) && !lesson.vietnameseText.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });
}

function getTopicName(topicId) {
  return state.topics.find((t) => t.id === topicId)?.name || topicId;
}

function updateLessonPickerButton(lesson) {
  if (!el.lessonPickerBtn || !lesson) return;
  const lvlClass = getLevelClass(lesson.level);
  el.lessonPickerBtn.classList.remove('level-a2', 'level-b1', 'level-b2');
  el.lessonPickerBtn.classList.add(lvlClass);

  if (el.lessonPickerLevelBadge) {
    el.lessonPickerLevelBadge.textContent = lesson.level;
    el.lessonPickerLevelBadge.className = `badge badge-level ${lvlClass}`;
  }
  if (el.lessonPickerTitle) {
    el.lessonPickerTitle.textContent = lesson.title;
  }
}

function updateTopicScrollControls() {
  const container = el.topicTabs;
  if (!container) return;
  const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
  const canLeft = container.scrollLeft > 4;
  const canRight = maxScroll - container.scrollLeft > 4;

  container.classList.toggle('can-scroll-left', canLeft);
  container.classList.toggle('can-scroll-right', canRight);
  el.topicScrollLeftBtn?.classList.toggle('is-hidden', !canLeft);
  el.topicScrollRightBtn?.classList.toggle('is-hidden', !canRight);
}

function renderTopicTabs() {
  const totalLessons = state.lessons.length;
  const totalTarget = state.curriculum?.totalTarget || 100;

  const tabs = [
    { id: 'ALL', name: 'Tất cả chủ đề', count: totalLessons, target: totalTarget },
    ...state.topics.map((topic) => ({
      id: topic.id,
      name: topic.name,
      count: state.lessons.filter((l) => l.topicId === topic.id).length,
      target: topic.targets?.total || 0
    }))
  ];

  const existingButtons = [...el.topicTabs.querySelectorAll('.topic-tab')];
  const sameTabs =
    existingButtons.length === tabs.length &&
    existingButtons.every((btn, idx) => btn.dataset.topicId === tabs[idx].id);

  if (!sameTabs) {
    el.topicTabs.innerHTML = tabs
      .map(
        (tab) => `
        <button
          type="button"
          role="tab"
          aria-selected="${state.activeTopicId === tab.id}"
          class="topic-tab ${state.activeTopicId === tab.id ? 'active' : ''}"
          data-topic-id="${escapeHtml(tab.id)}"
        >
          <span>${escapeHtml(tab.name)}</span>
          <span class="tab-count">${tab.count}/${tab.target}</span>
        </button>
      `
      )
      .join('');
    syncLiquidIndicator(el.topicTabs, '.topic-tab.active', { animate: false });
  } else {
    existingButtons.forEach((btn, idx) => {
      const tab = tabs[idx];
      const isActive = state.activeTopicId === tab.id;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      const countEl = btn.querySelector('.tab-count');
      if (countEl) countEl.textContent = `${tab.count}/${tab.target}`;
    });
    syncLiquidIndicator(el.topicTabs, '.topic-tab.active', { animate: true });
  }

  requestAnimationFrame(updateTopicScrollControls);
}

function getLessonStatusLabel(lesson) {
  const attempts = lesson.translationState?.attemptCount || 0;
  if (attempts > 0) return `${attempts} lần chấm`;
  const best = lesson.translationState?.bestScore;
  if (best !== null && best !== undefined) return `Điểm cao nhất: ${best}/100`;
  return lesson.translationState?.hasDraft ? 'Đã lưu nháp' : 'Chưa dịch';
}

function renderLessonStrip() {
  const filtered = getFilteredLessons();
  if (el.lessonPickerCountBadge) {
    el.lessonPickerCountBadge.textContent = `${filtered.length} / ${state.lessons.length} bài`;
  }
  if (filtered.length === 0) {
    el.lessonStrip.innerHTML = `
      <div class="empty-strip">
        <strong>Không tìm thấy bài học phù hợp.</strong>
        <p class="muted-small">Hãy thử đổi chủ đề, trình độ hoặc từ khóa tìm kiếm khác.</p>
      </div>
    `;
    return;
  }

  const existingChips = [...el.lessonStrip.querySelectorAll('.lesson-chip')];
  const sameChips =
    existingChips.length === filtered.length &&
    existingChips.every((chip, idx) => chip.dataset.lessonId === filtered[idx].id);

  if (sameChips) {
    existingChips.forEach((chip, idx) => {
      const lesson = filtered[idx];
      chip.classList.toggle('active', lesson.id === state.selectedLessonId);
      const statusEl = chip.querySelector('.lesson-chip-top .lesson-chip-sub');
      if (statusEl) statusEl.textContent = getLessonStatusLabel(lesson);
    });
    return;
  }

  el.lessonStrip.innerHTML = filtered
    .map((lesson, idx) => {
      const isSelected = lesson.id === state.selectedLessonId;
      const lvlClass = getLevelClass(lesson.level);
      return `
        <button
          type="button"
          class="lesson-chip ${isSelected ? 'active' : ''}"
          data-lesson-id="${escapeHtml(lesson.id)}"
          style="--i: ${Math.min(idx, 12)}"
        >
          <div class="lesson-chip-top">
            <span class="badge badge-level ${lvlClass}">${escapeHtml(lesson.level)}</span>
            <span class="lesson-chip-sub">${getLessonStatusLabel(lesson)}</span>
          </div>
          <div class="lesson-chip-title">${escapeHtml(lesson.title)}</div>
          <div class="lesson-chip-sub">${escapeHtml(getTopicName(lesson.topicId))} • ${lesson.wordCount} từ</div>
        </button>
      `;
    })
    .join('');
}

function renderVietnameseWithInlineHints(text, hints = []) {
  if (!text) return '';
  const indexedHints = hints
    .map((hint, idx) => ({ idx, vi: (hint.vi || '').trim() }))
    .filter((h) => h.vi.length > 0)
    .sort((a, b) => b.vi.length - a.vi.length);

  if (indexedHints.length === 0) return escapeHtml(text);

  const lowerText = text.toLowerCase();
  const matches = [];
  const occupied = new Array(text.length).fill(false);

  for (const h of indexedHints) {
    const needle = h.vi.toLowerCase();
    let searchFrom = 0;
    while (searchFrom < lowerText.length) {
      const pos = lowerText.indexOf(needle, searchFrom);
      if (pos === -1) break;
      const end = pos + needle.length;
      const charBefore = pos > 0 ? lowerText[pos - 1] : ' ';
      const charAfter = end < lowerText.length ? lowerText[end] : ' ';
      const boundaryBefore = /[\s.,;:!?“”"()\-–—]/.test(charBefore);
      const boundaryAfter = /[\s.,;:!?“”"()\-–—]/.test(charAfter);

      let overlaps = false;
      for (let i = pos; i < end; i++) {
        if (occupied[i]) {
          overlaps = true;
          break;
        }
      }

      if (boundaryBefore && boundaryAfter && !overlaps) {
        for (let i = pos; i < end; i++) occupied[i] = true;
        matches.push({ start: pos, end, hintIndex: h.idx });
        break;
      }
      searchFrom = pos + 1;
    }
  }

  matches.sort((a, b) => a.start - b.start);
  let html = '';
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) html += escapeHtml(text.slice(cursor, m.start));
    html += `<button type="button" class="inline-hint-mark" data-hint-index="${m.hintIndex}">${escapeHtml(text.slice(m.start, m.end))}</button>`;
    cursor = m.end;
  }
  if (cursor < text.length) html += escapeHtml(text.slice(cursor));
  return html;
}

function insertEnglishHint(phrase) {
  if (!phrase) return;
  const input = el.translationInput;
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  const prefix = input.value.slice(0, start);
  const suffix = input.value.slice(end);
  const spacer = prefix && !/\s$/.test(prefix) ? ' ' : '';
  input.value = `${prefix}${spacer}${phrase}${suffix}`;
  const newCursor = (prefix + spacer + phrase).length;
  input.focus();
  input.setSelectionRange(newCursor, newCursor);
  updateTranslationWordCount();
  triggerElasticBounce(el.translationWordBadge, { burst: 1.35 });
}

function renderSourceReadingContent(lesson) {
  if (!lesson) return;
  if (state.showingReference) {
    const referenceText = lesson.referenceTranslation || 'Chưa có bản dịch tham khảo.';
    el.vietnameseContent.classList.add('is-reference');
    el.vietnameseContent.textContent = referenceText;
    el.sourceWordBadge.textContent = `${countWords(referenceText)} words`;
    el.toggleRefBtn.textContent = 'Xem bản gốc';
    hideInlineHintPopup();
  } else {
    el.vietnameseContent.classList.remove('is-reference');
    el.vietnameseContent.innerHTML = renderVietnameseWithInlineHints(lesson.vietnameseText, lesson.hints || []);
    el.sourceWordBadge.textContent = `${lesson.wordCount} từ`;
    el.toggleRefBtn.textContent = 'Xem bản dịch tham khảo';
  }
}

function renderSelectedLesson() {
  const lesson = state.lessons.find((l) => l.id === state.selectedLessonId);
  if (!lesson) return;

  const sourcePanel = document.querySelector('.source-panel');
  if (sourcePanel) {
    sourcePanel.classList.remove('liquid-enter');
    void sourcePanel.offsetWidth;
    sourcePanel.classList.add('liquid-enter');
  }

  updateLessonPickerButton(lesson);

  const lvlClass = getLevelClass(lesson.level);
  el.lessonMeta.innerHTML = `
    <span class="badge badge-level ${lvlClass}">${escapeHtml(lesson.level)}</span>
    <span class="badge badge-topic">${escapeHtml(getTopicName(lesson.topicId))}</span>
    <span class="badge badge-style">${escapeHtml(lesson.style || 'Luyện dịch')}</span>
  `;
  el.lessonTitle.textContent = lesson.title;
  state.showingReference = false;
  renderSourceReadingContent(lesson);
  hideInlineHintPopup();

  const hints = lesson.hints || [];
  el.quickHintsList.innerHTML = hints
    .map((hint, idx) => {
      const insertEn = hint.en.split('/')[0].trim();
      return `
        <button
          type="button"
          class="quick-hint-chip"
          style="--i: ${idx}"
          data-insert="${escapeHtml(insertEn)}"
          title="${escapeHtml(hint.note || hint.en)}"
        >
          <span class="quick-hint-vi">${escapeHtml(hint.vi)}</span>
          <span class="quick-hint-arrow">→</span>
          <span class="quick-hint-en">${escapeHtml(insertEn)}</span>
        </button>
      `;
    })
    .join('');

  el.hintsList.innerHTML = hints
    .map(
      (hint, idx) => `
      <button type="button" class="hint-card" style="--i: ${idx}" data-insert="${escapeHtml(hint.en.split('/')[0].trim())}" title="Nhấn để chèn vào khung dịch">
        <div class="hint-vi">${escapeHtml(hint.vi)}</div>
        <div class="hint-en">${escapeHtml(hint.en)}</div>
        <div class="hint-meta">${escapeHtml(hint.pos || '')}${hint.note ? ` • ${escapeHtml(hint.note)}` : ''}</div>
      </button>
    `
    )
    .join('');
}

function updateTranslationWordCount() {
  el.translationWordBadge.textContent = `${countWords(el.translationInput.value)} words`;
}

function renderEvaluationVersion() {
  if (!state.currentEvaluation) return;
  const text =
    state.activeVersionTab === 'corrected'
      ? state.currentEvaluation.correctedUserVersion
      : state.currentEvaluation.modelVersion;
  el.evalVersionContent.style.animation = 'none';
  void el.evalVersionContent.offsetWidth;
  el.evalVersionContent.style.animation = '';
  el.evalVersionContent.textContent = text || '(Không có nội dung)';
}

function renderEvaluation(evaluation, modelName, createdAt) {
  state.currentEvaluation = evaluation;
  if (!evaluation) {
    el.evaluationPanel.classList.add('hidden');
    return;
  }

  el.evaluationPanel.classList.remove('hidden');
  el.overallScoreCircle.textContent = evaluation.overallScore ?? '--';
  el.cefrBadge.textContent = evaluation.cefrEstimated || '--';
  el.cefrBadge.className = `badge badge-level ${getLevelClass(evaluation.cefrEstimated)}`;
  el.evalModelMeta.textContent = [
    modelName ? `Model: ${modelName}` : null,
    createdAt ? `Chấm lúc: ${formatDate(createdAt)}` : null
  ]
    .filter(Boolean)
    .join(' • ');
  el.evalSummary.textContent = evaluation.summary || '';

  const breakdownLabels = {
    accuracy: 'Truyền tải ý nghĩa',
    grammar: 'Ngữ pháp & Cấu trúc',
    vocabulary: 'Từ vựng & Tự nhiên',
    styleAndDialogue: 'Văn phong & Hội thoại'
  };
  const breakdown = evaluation.breakdown || {};
  el.evalBreakdown.innerHTML = Object.entries(breakdownLabels)
    .map(([key, label]) => {
      const val = typeof breakdown[key] === 'number' ? breakdown[key] : 0;
      return `
        <div class="metric-item">
          <div class="metric-top">
            <span>${label}</span>
            <span>${val}/100</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${Math.min(100, Math.max(0, val))}%"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const strengths = Array.isArray(evaluation.strengths) ? evaluation.strengths : [];
  el.evalStrengths.innerHTML = strengths.length
    ? strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join('')
    : '<li>Chưa có nhận xét điểm mạnh.</li>';

  const hintsCheck = Array.isArray(evaluation.hintsCheck) ? evaluation.hintsCheck : [];
  el.evalHintsCheck.innerHTML = hintsCheck.length
    ? hintsCheck
        .map(
          (h) => `
          <li>
            <strong>${escapeHtml(h.vi)}</strong>:
            ${h.used ? 'Đã áp dụng' : 'Chưa dùng'}
            ${h.comment ? ` — ${escapeHtml(h.comment)}` : ''}
          </li>
        `
        )
        .join('')
    : '<li>Không có dữ liệu kiểm tra từ gợi ý.</li>';

  const issues = Array.isArray(evaluation.issues) ? evaluation.issues : [];
  el.evalIssues.innerHTML = issues.length
    ? issues
        .map(
          (issue) => `
          <div class="issue-item">
            <div class="issue-diff">
              <span class="issue-orig">${escapeHtml(issue.original)}</span>
              <span>→</span>
              <span class="issue-fix">${escapeHtml(issue.suggestion)}</span>
            </div>
            <div>${escapeHtml(issue.explanation)}</div>
          </div>
        `
        )
        .join('')
    : '<p class="muted-small">Không phát hiện lỗi đáng kể nào!</p>';

  renderEvaluationVersion();
  syncLiquidIndicator(document.querySelector('.version-tabs'), '.version-tab.active', { animate: false });
}

function renderHistory(record) {
  state.currentRecord = record;
  const attempts = record?.attempts || [];
  const draftCount = attempts.filter((a) => a.status === 'draft').length;
  el.attemptCountBadge.textContent = `${attempts.length} bản`;
  if (el.clearDraftsBtn) {
    el.clearDraftsBtn.classList.toggle('hidden', draftCount === 0);
    el.clearDraftsBtn.textContent = draftCount > 1 ? `Xóa ${draftCount} bản nháp` : 'Xóa bản nháp';
  }

  el.saveStatusText.textContent = record?.updatedAt
    ? `Đã lưu lần cuối: ${formatDate(record.updatedAt)}`
    : 'Chưa có bản lưu';

  if (attempts.length === 0) {
    el.historyList.innerHTML = '<p class="muted-small">Chưa có bản dịch nào được lưu cho bài học này.</p>';
    return;
  }

  el.historyList.innerHTML = attempts
    .map((att, index) => {
      const score = att.evaluation?.overallScore;
      const badge =
        att.status === 'evaluated' && typeof score === 'number'
          ? `<span class="badge badge-done">${score}/100</span>`
          : `<span class="badge badge-topic">Bản nháp</span>`;

      return `
        <div class="history-row">
          <button type="button" class="history-item" data-attempt-index="${index}">
            <div style="min-width: 0;">
              <div><strong>${formatDate(att.createdAt)}</strong> ${att.model ? `• ${escapeHtml(att.model)}` : ''}</div>
              <div class="history-preview">${escapeHtml(att.englishTranslation)}</div>
            </div>
            ${badge}
          </button>
          <button
            type="button"
            class="history-delete-btn"
            data-attempt-id="${escapeHtml(att.id || '')}"
            data-attempt-index="${index}"
            title="Xóa bản lưu này"
            aria-label="Xóa bản lưu này"
          >
            ✕
          </button>
        </div>
      `;
    })
    .join('');
}

function applyRecordToEditor(record) {
  renderHistory(record);
  el.translationInput.value = record?.latestDraft || '';
  updateTranslationWordCount();

  const latestEvaluated = (record?.attempts || []).find((a) => a.status === 'evaluated' && a.evaluation);
  if (latestEvaluated) {
    renderEvaluation(latestEvaluated.evaluation, latestEvaluated.model, latestEvaluated.createdAt);
  } else {
    renderEvaluation(null);
  }
}

function selectLesson(lessonId) {
  state.selectedLessonId = lessonId;
  hideAlert();
  renderLessonStrip();
  renderSelectedLesson();
  applyRecordToEditor(AppStorage.getLessonRecord(lessonId));
}

function refreshLessonsFromProgress({ preserveSelection = true } = {}) {
  const merged = AppStorage.attachProgressToLessons(state.lessonsData);
  state.curriculum = merged.curriculum;
  state.topics = merged.topics || [];
  state.lessons = merged.lessons || [];

  renderTopicTabs();
  renderLessonStrip();

  if ((!preserveSelection || !state.selectedLessonId) && state.lessons.length > 0) {
    selectLesson(state.lessons[0].id);
  }
}

function deleteSavedTranslation({ attemptId = null, attemptIndex = null, scope = 'all' } = {}) {
  const lessonId = state.selectedLessonId;
  if (!lessonId) return;

  hideAlert();
  const res = AppStorage.deleteLessonRecord(lessonId, { attemptId, attemptIndex, scope });
  applyRecordToEditor(res.record || null);
  refreshLessonsFromProgress({ preserveSelection: true });
  showAlert(
    attemptId || Number.isInteger(attemptIndex)
      ? 'Đã xóa bản dịch khỏi lịch sử.'
      : 'Đã xóa tất cả bản nháp đã lưu của bài này.',
    'info'
  );
}

function saveDraft() {
  const lesson = state.lessons.find((l) => l.id === state.selectedLessonId);
  const englishTranslation = el.translationInput.value;
  if (!lesson) return;
  if (!englishTranslation.trim()) {
    showAlert('Vui lòng nhập bản dịch tiếng Anh trước khi lưu.', 'error');
    return;
  }

  hideAlert();
  const record = AppStorage.saveLessonRecord({
    lesson,
    englishTranslation,
    status: 'draft',
    recordAttempt: true
  });
  renderHistory(record);
  refreshLessonsFromProgress({ preserveSelection: true });
  showAlert('Đã lưu bản dịch thành công.', 'success');
}

async function evaluateWithAi() {
  const lesson = state.lessons.find((l) => l.id === state.selectedLessonId);
  const englishTranslation = el.translationInput.value.trim();
  if (!lesson) return;

  if (!englishTranslation) {
    showAlert('Vui lòng nhập bản dịch tiếng Anh trước khi gửi AI đánh giá.', 'error');
    return;
  }

  if (!state.apiKey.trim()) {
    openSettingsModal();
    showAlert('Vui lòng nhập Google AI Studio API Key trong phần Cài đặt trước khi chấm điểm.', 'info');
    return;
  }

  hideAlert();
  el.evaluateBtn.disabled = true;
  el.evaluateBtn.classList.add('is-loading');
  el.evaluateBtn.textContent = 'Đang chấm bằng AI Studio...';

  try {
    const aiResult = await AppAI.evaluateTranslation({
      lesson,
      englishTranslation,
      apiKey: state.apiKey.trim(),
      model: state.model
    });
    const record = AppStorage.saveLessonRecord({
      lesson,
      englishTranslation,
      status: 'evaluated',
      evaluation: aiResult.evaluation,
      model: aiResult.model,
      recordAttempt: true
    });
    renderHistory(record);
    renderEvaluation(aiResult.evaluation, aiResult.model, new Date().toISOString());
    refreshLessonsFromProgress({ preserveSelection: true });
    showAlert('Đã đánh giá xong và lưu kết quả.', 'success');
    scrollToEvaluationPanel();
  } catch (err) {
    showAlert(err.message, 'error');
  } finally {
    el.evaluateBtn.disabled = false;
    el.evaluateBtn.classList.remove('is-loading');
    el.evaluateBtn.textContent = 'Chấm điểm bằng AI Studio';
  }
}

const inlineHintPopupState = {
  isOpen: false,
  runner: null,
  activeMark: null,
  insertPhrase: ''
};

function getInlineHintRunner() {
  if (!inlineHintPopupState.runner && el.inlineHintPopup) {
    inlineHintPopupState.runner = createSpringRunner({
      initialScale: 0,
      stiffness: 0.12,
      damping: 0.72,
      squeeze: 1.3,
      speed: 0.16,
      onFrame: ({ baseScale, sX, sY }) => {
        const yOffset = -(1 - baseScale) * 20;
        el.inlineHintPopup.style.transform = `scale(${sX.toFixed(4)}, ${sY.toFixed(4)}) translateY(${yOffset.toFixed(2)}px)`;
      }
    });
  }
  return inlineHintPopupState.runner;
}

function showInlineHintPopup(markEl, hint) {
  const popup = el.inlineHintPopup;
  const wrap = markEl.closest('.reading-wrap');
  if (!popup || !wrap || !hint) return;

  if (inlineHintPopupState.activeMark && inlineHintPopupState.activeMark !== markEl) {
    inlineHintPopupState.activeMark.classList.remove('active');
  }
  inlineHintPopupState.activeMark = markEl;
  markEl.classList.add('active');
  inlineHintPopupState.insertPhrase = hint.en.split('/')[0].trim();

  el.inlineHintVi.textContent = hint.vi;
  el.inlineHintPos.textContent = hint.pos || 'từ gợi ý';
  el.inlineHintEn.textContent = hint.en;
  el.inlineHintNote.textContent = hint.note || '';
  el.inlineHintNote.classList.toggle('hidden', !hint.note);

  const wrapRect = wrap.getBoundingClientRect();
  const markRect = markEl.getBoundingClientRect();
  const popupWidth = 260;
  const rawLeft = markRect.left - wrapRect.left + markRect.width / 2 - popupWidth / 2;
  const clampedLeft = Math.max(4, Math.min(rawLeft, Math.max(4, wrapRect.width - popupWidth - 4)));
  const top = markRect.bottom - wrapRect.top + 8;

  popup.style.left = `${clampedLeft}px`;
  popup.style.top = `${top}px`;

  inlineHintPopupState.isOpen = true;
  popup.classList.add('active');
  popup.setAttribute('aria-hidden', 'false');
  getInlineHintRunner()?.launch({ target: 1, burst: 1.6 });
}

function hideInlineHintPopup() {
  const s = inlineHintPopupState;
  if (s.activeMark) {
    s.activeMark.classList.remove('active');
    s.activeMark = null;
  }
  if (!s.isOpen || !el.inlineHintPopup) return;
  s.isOpen = false;
  el.inlineHintPopup.classList.remove('active');
  el.inlineHintPopup.setAttribute('aria-hidden', 'true');
  getInlineHintRunner()?.launch({ target: 0, burst: 0.85 });
}

function openSettingsModal() {
  el.apiKeyInput.value = state.apiKey;
  populateModelSelect(state.model);
  el.settingsFeedback.classList.add('hidden');
  openModalWithSpring(el.settingsModal);
}

let modelMenuController = null;

function closeSettingsModal() {
  modelMenuController?.setOpen(false);
  closeModalWithSpring(el.settingsModal);
}

function openCoachMarkModal() {
  if (!el.coachMarkModal) return;
  if (el.coachMarkDontShowAgain) {
    el.coachMarkDontShowAgain.checked = !AppStorage.shouldShowCoachMark();
  }
  openModalWithSpring(el.coachMarkModal);
}

function closeCoachMarkModal() {
  if (el.coachMarkDontShowAgain) {
    AppStorage.setHideCoachMark(el.coachMarkDontShowAgain.checked);
  }
  closeModalWithSpring(el.coachMarkModal);
}

function showFeedbackAlert(message, type = 'info') {
  if (!el.feedbackAlert) return;
  el.feedbackAlert.className = `alert alert-${type}`;
  el.feedbackAlert.textContent = message;
  el.feedbackAlert.classList.remove('hidden');
}

function renderFeedbackPreviews() {
  if (!el.feedbackImagePreviews) return;
  if (!state.feedbackImages.length) {
    el.feedbackImagePreviews.innerHTML = '';
    el.feedbackImagePreviews.classList.add('hidden');
    return;
  }
  el.feedbackImagePreviews.classList.remove('hidden');
  el.feedbackImagePreviews.innerHTML = state.feedbackImages
    .map(
      (img) => `
      <div class="feedback-preview-item" title="${escapeHtml(img.name)} (${Math.max(1, Math.round(img.sizeBytes / 1024))} KB)">
        <img src="${img.dataUrl}" alt="${escapeHtml(img.name)}" />
        <button type="button" class="feedback-preview-remove" data-remove-img="${escapeHtml(img.id)}" aria-label="Xóa ảnh">✕</button>
      </div>
    `
    )
    .join('');
}

async function handleFeedbackFiles(fileList) {
  const maxImages = Number(window.APP_CONFIG?.feedbackMaxImages) || 2;
  const files = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith('image/'));
  if (!files.length) return;

  for (const file of files) {
    if (state.feedbackImages.length >= maxImages) {
      showFeedbackAlert(`Chỉ đính kèm tối đa ${maxImages} ảnh cho mỗi góp ý.`, 'info');
      break;
    }
    try {
      const compressed = await AppFeedback.compressFeedbackImage(file);
      state.feedbackImages.push(compressed);
    } catch (err) {
      showFeedbackAlert(err.message, 'error');
    }
  }
  renderFeedbackPreviews();
}

function openFeedbackModal() {
  if (!el.feedbackModal) return;
  const lesson = state.lessons.find((l) => l.id === state.selectedLessonId);
  if (el.feedbackContextLabel) {
    el.feedbackContextLabel.textContent = lesson ? `[${lesson.level}] ${lesson.title}` : 'Trang chung';
  }
  el.feedbackAlert?.classList.add('hidden');
  if (el.feedbackCharCount && el.feedbackMessage) {
    el.feedbackCharCount.textContent = `${el.feedbackMessage.value.length} / 1500`;
  }
  openModalWithSpring(el.feedbackModal);
  requestAnimationFrame(() => {
    syncLiquidIndicator(el.feedbackTypeGroup, '.pill.active', { animate: false });
    el.feedbackMessage?.focus();
  });
}

function closeFeedbackModal() {
  closeModalWithSpring(el.feedbackModal);
}

async function submitFeedbackForm() {
  const message = (el.feedbackMessage?.value || '').trim();
  if (message.length < 5) {
    showFeedbackAlert('Vui lòng nhập nội dung góp ý tối thiểu 5 ký tự.', 'error');
    el.feedbackMessage?.focus();
    return;
  }

  const lesson = state.lessons.find((l) => l.id === state.selectedLessonId);
  const includeContext = Boolean(el.feedbackIncludeContext?.checked);
  const context = includeContext
    ? {
        lessonId: lesson?.id || '',
        lessonTitle: lesson?.title || '',
        level: lesson?.level || '',
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        url: window.location.href
      }
    : {
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        url: window.location.href
      };

  el.submitFeedbackBtn.disabled = true;
  el.submitFeedbackBtn.classList.add('is-loading');
  el.submitFeedbackBtn.textContent = 'Đang gửi...';

  try {
    await AppFeedback.submitFeedback({
      type: state.feedbackType,
      typeLabel: state.feedbackTypeLabel,
      message,
      contact: (el.feedbackContact?.value || '').trim(),
      website: el.feedbackWebsite?.value || '',
      context,
      images: state.feedbackImages
    });

    el.feedbackMessage.value = '';
    el.feedbackCharCount.textContent = '0 / 1500';
    state.feedbackImages = [];
    renderFeedbackPreviews();
    closeFeedbackModal();
    showAlert('Cảm ơn bạn! Góp ý đã được gửi thành công.', 'success');
  } catch (err) {
    showFeedbackAlert(err.message, 'error');
  } finally {
    el.submitFeedbackBtn.disabled = false;
    el.submitFeedbackBtn.classList.remove('is-loading');
    el.submitFeedbackBtn.textContent = 'Gửi Feedback';
  }
}

function openLessonPickerModal() {
  if (!el.lessonPickerModal) return;
  el.lessonPickerBtn.classList.add('active');
  el.lessonPickerBtn.setAttribute('aria-expanded', 'true');
  openModalWithSpring(el.lessonPickerModal);
  requestAnimationFrame(() => {
    syncLiquidIndicator(el.topicTabs, '.topic-tab.active', { animate: false });
    syncLiquidIndicator(el.levelFilters, '.pill.active', { animate: false });
    updateTopicScrollControls();
  });
}

function closeLessonPickerModal() {
  if (!el.lessonPickerModal) return;
  el.lessonPickerBtn.classList.remove('active');
  el.lessonPickerBtn.setAttribute('aria-expanded', 'false');
  closeModalWithSpring(el.lessonPickerModal);
}

function bindInteractiveBounce() {
  const interactiveSelector = [
    '.btn', '.icon-btn', '.lesson-picker-trigger', '.topic-scroll-btn', '.topic-tab', '.pill', '.lesson-chip',
    '.quick-hint-chip', '.hint-card', '.inline-hint-mark', '.history-item', '.history-delete-btn', '.version-tab',
    '.elastic-trigger', '.elastic-menu-item', '.select-input',
    '.metric-item', '.issue-item', '.score-circle', '.badge', '.word-badge'
  ].join(', ');
  let pressedEl = null;

  document.addEventListener('pointerdown', (e) => {
    const target = e.target.closest(interactiveSelector);
    if (target && !target.disabled) {
      pressedEl = target;
      target.classList.remove('is-bouncing');
      target.classList.add('is-pressing');
    }
  });

  const releasePress = (shouldBounce) => {
    if (!pressedEl) return;
    const target = pressedEl;
    pressedEl = null;
    target.classList.remove('is-pressing');
    if (shouldBounce && !target.disabled) {
      triggerElasticBounce(target);
    }
  };

  document.addEventListener('pointerup', () => releasePress(true));
  document.addEventListener('pointercancel', () => releasePress(false));
  document.addEventListener('click', (e) => {
    if (e.detail === 0) {
      const target = e.target.closest(interactiveSelector);
      if (target && !target.disabled) triggerElasticBounce(target);
    }
  });
}

function bindEvents() {
  bindNavHoverGlide(el.topicTabs, '.topic-tab', '.topic-tab.active');
  bindNavHoverGlide(el.levelFilters, '.pill', '.pill.active');
  bindNavHoverGlide(el.feedbackTypeGroup, '.pill', '.pill.active');
  bindNavHoverGlide(document.querySelector('.version-tabs'), '.version-tab', '.version-tab.active');
  bindInteractiveBounce();

  el.topicTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.topic-tab');
    if (!btn) return;
    state.activeTopicId = btn.dataset.topicId;
    renderTopicTabs();
    renderLessonStrip();
    btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  });

  el.topicTabs.addEventListener('scroll', updateTopicScrollControls, { passive: true });
  el.topicTabs.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.topicTabs.scrollWidth > el.topicTabs.clientWidth) {
        e.preventDefault();
        el.topicTabs.scrollLeft += e.deltaY;
      }
    },
    { passive: false }
  );

  el.topicScrollLeftBtn.addEventListener('click', () => el.topicTabs.scrollBy({ left: -240, behavior: 'smooth' }));
  el.topicScrollRightBtn.addEventListener('click', () => el.topicTabs.scrollBy({ left: 240, behavior: 'smooth' }));

  el.levelFilters.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    state.activeLevel = pill.dataset.level;
    el.levelFilters.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    syncLiquidIndicator(el.levelFilters, '.pill.active', { animate: true });
    renderLessonStrip();
  });

  window.addEventListener('resize', () => {
    syncLiquidIndicator(el.topicTabs, '.topic-tab.active', { animate: false });
    syncLiquidIndicator(el.levelFilters, '.pill.active', { animate: false });
    syncLiquidIndicator(el.feedbackTypeGroup, '.pill.active', { animate: false });
    syncLiquidIndicator(document.querySelector('.version-tabs'), '.version-tab.active', { animate: false });
    updateTopicScrollControls();
  });

  attachElasticMenu({
    trigger: el.statusDropdownBtn,
    popup: el.statusMenuPopup,
    onSelect: (value, label) => {
      state.activeStatus = value;
      el.statusDropdownLabel.textContent = label;
      renderLessonStrip();
    }
  });

  el.searchInput.addEventListener('input', () => {
    state.searchQuery = el.searchInput.value;
    renderLessonStrip();
  });

  el.lessonStrip.addEventListener('click', (e) => {
    const chip = e.target.closest('.lesson-chip');
    if (!chip) return;
    selectLesson(chip.dataset.lessonId);
    closeLessonPickerModal();
  });

  const hintsDetailController = attachElasticMenu({
    trigger: el.hintsDetailBtn,
    popup: el.hintsDetailPopup,
    centerX: false,
    direction: 'up',
    travel: 20
  });

  el.toggleHintsBtn.addEventListener('click', () => {
    state.hintsVisible = !state.hintsVisible;
    el.hintsWrap.classList.toggle('is-collapsed', !state.hintsVisible);
    el.toggleHintsBtn.textContent = state.hintsVisible ? 'Ẩn' : 'Hiện';
  });

  el.quickHintsList.addEventListener('click', (e) => {
    const chip = e.target.closest('.quick-hint-chip');
    if (chip) insertEnglishHint(chip.dataset.insert);
  });

  el.hintsList.addEventListener('click', (e) => {
    const card = e.target.closest('.hint-card');
    if (!card) return;
    insertEnglishHint(card.dataset.insert);
    hintsDetailController?.setOpen(false);
  });

  el.vietnameseContent.addEventListener('click', (e) => {
    const mark = e.target.closest('.inline-hint-mark');
    if (!mark) return;
    e.stopPropagation();
    const lesson = state.lessons.find((l) => l.id === state.selectedLessonId);
    const hint = lesson?.hints?.[Number(mark.dataset.hintIndex)];
    if (!hint) return;
    if (inlineHintPopupState.activeMark === mark && inlineHintPopupState.isOpen) {
      hideInlineHintPopup();
    } else {
      showInlineHintPopup(mark, hint);
    }
  });

  el.inlineHintInsertBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    insertEnglishHint(inlineHintPopupState.insertPhrase);
    hideInlineHintPopup();
  });

  window.addEventListener('click', (e) => {
    if (
      inlineHintPopupState.isOpen &&
      !el.inlineHintPopup.contains(e.target) &&
      !e.target.closest('.inline-hint-mark')
    ) {
      hideInlineHintPopup();
    }
  });

  el.toggleRefBtn.addEventListener('click', () => {
    const lesson = state.lessons.find((l) => l.id === state.selectedLessonId);
    if (!lesson) return;
    state.showingReference = !state.showingReference;
    renderSourceReadingContent(lesson);
    triggerElasticBounce(el.vietnameseContent, { burst: 1.16 });
  });

  el.translationInput.addEventListener('input', updateTranslationWordCount);
  el.translationInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      evaluateWithAi();
    }
  });

  el.saveDraftBtn.addEventListener('click', saveDraft);
  el.evaluateBtn.addEventListener('click', evaluateWithAi);

  document.querySelectorAll('.version-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.activeVersionTab = tab.dataset.version;
      document.querySelectorAll('.version-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      syncLiquidIndicator(document.querySelector('.version-tabs'), '.version-tab.active', { animate: true });
      renderEvaluationVersion();
    });
  });

  el.clearDraftsBtn.addEventListener('click', () => deleteSavedTranslation({ scope: 'drafts' }));

  el.historyList.addEventListener('click', (e) => {
    const delBtn = e.target.closest('.history-delete-btn');
    if (delBtn) {
      e.stopPropagation();
      const attemptId = delBtn.dataset.attemptId || null;
      const attemptIndex = delBtn.dataset.attemptIndex !== undefined ? Number(delBtn.dataset.attemptIndex) : null;
      deleteSavedTranslation({ attemptId, attemptIndex });
      return;
    }

    const item = e.target.closest('.history-item');
    if (!item || !state.currentRecord) return;
    const attempt = state.currentRecord.attempts?.[Number(item.dataset.attemptIndex)];
    if (!attempt) return;
    el.translationInput.value = attempt.englishTranslation || '';
    updateTranslationWordCount();
    renderEvaluation(attempt.evaluation || null, attempt.model, attempt.createdAt);
  });

  el.settingsBtn.addEventListener('click', openSettingsModal);
  el.closeSettingsBtn.addEventListener('click', closeSettingsModal);
  el.settingsModal.addEventListener('click', (e) => {
    if (e.target === el.settingsModal) closeSettingsModal();
  });

  el.toggleKeyVisBtn.addEventListener('click', () => {
    const isPwd = el.apiKeyInput.type === 'password';
    el.apiKeyInput.type = isPwd ? 'text' : 'password';
    el.toggleKeyVisBtn.textContent = isPwd ? 'Ẩn' : 'Hiện';
  });

  modelMenuController = attachElasticMenu({
    trigger: el.modelDropdownBtn,
    popup: el.modelMenuPopup,
    centerX: false,
    direction: 'up',
    travel: 20,
    onSelect: (value, label) => {
      state.model = value;
      if (el.modelDropdownLabel) {
        el.modelDropdownLabel.textContent = label;
        el.modelDropdownLabel.title = label;
      }
      persistAiSettings();
    }
  });

  el.testKeyBtn.addEventListener('click', async () => {
    const rawKey = el.apiKeyInput.value.trim();
    el.settingsFeedback.className = 'alert alert-info';
    el.settingsFeedback.textContent = 'Đang kiểm tra kết nối tới Google AI Studio...';
    el.settingsFeedback.classList.remove('hidden');
    el.testKeyBtn.disabled = true;

    try {
      const { models, preferredModel } = await AppAI.testGeminiApiKey(rawKey);
      const previousSelection = state.model;
      state.apiKey = rawKey;
      state.availableModels = models;

      if (preferredModel) {
        state.model = preferredModel.name;
      } else if (models.some((m) => m.name === previousSelection)) {
        state.model = previousSelection;
      } else if (models[0]) {
        state.model = models[0].name;
      }

      populateModelSelect(state.model);
      persistAiSettings();
      triggerElasticBounce(el.modelDropdownBtn);

      el.settingsFeedback.className = 'alert alert-success';
      el.settingsFeedback.textContent = preferredModel
        ? `Kết nối thành công! Đã tự động chọn ${preferredModel.displayName || preferredModel.name}.`
        : `Kết nối thành công! Tìm thấy ${models.length} mô hình Gemini khả dụng.`;
    } catch (err) {
      el.settingsFeedback.className = 'alert alert-error';
      el.settingsFeedback.textContent = err.message;
    } finally {
      el.testKeyBtn.disabled = false;
    }
  });

  el.saveSettingsBtn.addEventListener('click', () => {
    const hadKey = Boolean(state.apiKey.trim());
    const nextKey = el.apiKeyInput.value.trim();

    if (!nextKey) {
      if (hadKey) {
        state.apiKey = '';
        persistAiSettings();
        closeSettingsModal();
        showAlert('Đã xóa Google AI Studio API Key.', 'info');
        return;
      }
      el.settingsFeedback.className = 'alert alert-error';
      el.settingsFeedback.textContent = 'Vui lòng nhập Google AI Studio API Key trước khi lưu.';
      el.settingsFeedback.classList.remove('hidden');
      el.apiKeyInput.focus();
      return;
    }

    state.apiKey = nextKey;
    persistAiSettings();
    closeSettingsModal();
    showAlert(`Đã lưu cài đặt AI Studio (Model: ${state.model}).`, 'success');
  });

  el.feedbackBtn.addEventListener('click', openFeedbackModal);
  el.closeFeedbackBtn.addEventListener('click', closeFeedbackModal);
  el.feedbackModal.addEventListener('click', (e) => {
    if (e.target === el.feedbackModal) closeFeedbackModal();
  });
  el.feedbackTypeGroup.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    state.feedbackType = pill.dataset.type || 'suggestion';
    state.feedbackTypeLabel = pill.dataset.label || pill.textContent.trim();
    el.feedbackTypeGroup.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    syncLiquidIndicator(el.feedbackTypeGroup, '.pill.active', { animate: true });
  });
  el.feedbackMessage.addEventListener('input', () => {
    el.feedbackCharCount.textContent = `${el.feedbackMessage.value.length} / 1500`;
  });
  el.feedbackPickImageBtn.addEventListener('click', () => el.feedbackImageInput.click());
  el.feedbackImageInput.addEventListener('change', async () => {
    await handleFeedbackFiles(el.feedbackImageInput.files);
    el.feedbackImageInput.value = '';
  });
  el.feedbackModal.addEventListener('paste', async (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles = Array.from(items)
      .filter((item) => item.type && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      e.preventDefault();
      await handleFeedbackFiles(imageFiles);
    }
  });
  el.feedbackImagePreviews.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-img]');
    if (!btn) return;
    state.feedbackImages = state.feedbackImages.filter((img) => img.id !== btn.dataset.removeImg);
    renderFeedbackPreviews();
  });
  el.submitFeedbackBtn.addEventListener('click', submitFeedbackForm);

  el.lessonPickerBtn.addEventListener('click', () => {
    if (el.lessonPickerModal.classList.contains('hidden')) {
      openLessonPickerModal();
    } else {
      closeLessonPickerModal();
    }
  });
  el.closeLessonPickerBtn.addEventListener('click', closeLessonPickerModal);
  el.lessonPickerModal.addEventListener('click', (e) => {
    if (e.target === el.lessonPickerModal) closeLessonPickerModal();
  });

  el.closeCoachMarkBtn?.addEventListener('click', closeCoachMarkModal);
  el.confirmCoachMarkBtn?.addEventListener('click', closeCoachMarkModal);
  el.coachMarkDontShowAgain?.addEventListener('change', () => {
    AppStorage.setHideCoachMark(el.coachMarkDontShowAgain.checked);
  });
  el.coachMarkModal?.addEventListener('click', (e) => {
    if (e.target === el.coachMarkModal) closeCoachMarkModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (inlineHintPopupState.isOpen) hideInlineHintPopup();
    if (!el.lessonPickerModal.classList.contains('hidden')) closeLessonPickerModal();
    if (!el.settingsModal.classList.contains('hidden') && !modelMenuController?.isOpen()) closeSettingsModal();
    if (!el.feedbackModal.classList.contains('hidden')) closeFeedbackModal();
    if (el.coachMarkModal && !el.coachMarkModal.classList.contains('hidden')) closeCoachMarkModal();
  });
}

function applyRoundedFavicon(src = './logo.jpg', radius = 16) {
  const link = document.getElementById('appFavicon');
  if (!link) return;
  const img = new Image();
  img.onload = () => {
    try {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.beginPath();
      ctx.moveTo(radius, 0);
      ctx.arcTo(size, 0, size, size, radius);
      ctx.arcTo(size, size, 0, size, radius);
      ctx.arcTo(0, size, 0, 0, radius);
      ctx.arcTo(0, 0, size, 0, radius);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, 0, 0, size, size);
      link.type = 'image/png';
      link.href = canvas.toDataURL('image/png');
    } catch {
      // Ignore canvas taint if opened under strict origin rules
    }
  };
  img.src = src;
}

async function init() {
  applyRoundedFavicon();
  cacheElements();
  bindEvents();

  const youtubeUrl = window.APP_CONFIG?.youtubeGuideUrl;
  if (youtubeUrl) {
    if (el.settingsYoutubeBtn) el.settingsYoutubeBtn.href = youtubeUrl;
    if (el.coachMarkYoutubeBtn) el.coachMarkYoutubeBtn.href = youtubeUrl;
  }

  populateModelSelect(state.model);
  updateKeyIndicator();
  syncLiquidIndicator(el.levelFilters, '.pill.active', { animate: false });

  if (AppStorage.shouldShowCoachMark()) {
    openCoachMarkModal();
  }

  try {
    const res = await fetch('./data/lessons.json');
    if (!res.ok) {
      throw new Error(`Không thể tải dữ liệu bài học (${res.status})`);
    }
    state.lessonsData = await res.json();
    refreshLessonsFromProgress({ preserveSelection: false });
  } catch (err) {
    showAlert(`Không thể khởi tạo ứng dụng: ${err.message}`, 'error');
  }
}

document.addEventListener('DOMContentLoaded', init);
