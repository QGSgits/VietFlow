(function initAppStorage(root, factory) {
  const utils = typeof require === 'function' ? require('./utils') : root.AppUtils;
  const api = factory(utils);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.AppStorage = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, (utils) => {
  const STORAGE_KEYS = {
    API_KEY: 'vietflow_ai_studio_key',
    MODEL: 'vietflow_ai_studio_model',
    MODELS_LIST: 'vietflow_ai_studio_models',
    TRANSLATIONS: 'vietflow_translations_v1',
    FEEDBACK_LAST_AT: 'vietflow_feedback_last_at',
    HIDE_COACH_MARK: 'vietflow_hide_coach_mark'
  };

  const LEGACY_KEYS = {
    API_KEY: 'viet_eng_ai_studio_key',
    MODEL: 'viet_eng_ai_studio_model',
    MODELS_LIST: 'viet_eng_ai_studio_models',
    TRANSLATIONS: 'viet_eng_translations_v1',
    FEEDBACK_LAST_AT: 'viet_eng_feedback_last_at'
  };

  function getStore(customStore) {
    return customStore || globalThis.localStorage;
  }

  function readWithMigration(store, keyName) {
    const nextKey = STORAGE_KEYS[keyName];
    const currentVal = store.getItem(nextKey);
    if (currentVal !== null) return currentVal;

    const legacyKey = LEGACY_KEYS[keyName];
    const legacyVal = legacyKey ? store.getItem(legacyKey) : null;
    if (legacyVal !== null) {
      store.setItem(nextKey, legacyVal);
      if (typeof store.removeItem === 'function') {
        store.removeItem(legacyKey);
      }
    }
    return legacyVal;
  }

  function readAiSettings(customStore) {
    const store = getStore(customStore);
    let availableModels = [];
    try {
      const parsed = JSON.parse(readWithMigration(store, 'MODELS_LIST') || '[]');
      if (Array.isArray(parsed)) availableModels = parsed;
    } catch {
      availableModels = [];
    }
    return {
      apiKey: readWithMigration(store, 'API_KEY') || '',
      model: readWithMigration(store, 'MODEL') || 'gemini-3.1-flash-lite',
      availableModels
    };
  }

  function saveAiSettings({ apiKey, model, availableModels }, customStore) {
    const store = getStore(customStore);
    store.setItem(STORAGE_KEYS.API_KEY, String(apiKey || ''));
    store.setItem(STORAGE_KEYS.MODEL, String(model || 'gemini-3.1-flash-lite'));
    store.setItem(STORAGE_KEYS.MODELS_LIST, JSON.stringify(availableModels || []));
  }

  function shouldShowCoachMark(customStore) {
    return getStore(customStore).getItem(STORAGE_KEYS.HIDE_COACH_MARK) !== '1';
  }

  function setHideCoachMark(hidden, customStore) {
    const store = getStore(customStore);
    if (hidden) {
      store.setItem(STORAGE_KEYS.HIDE_COACH_MARK, '1');
    } else if (typeof store.removeItem === 'function') {
      store.removeItem(STORAGE_KEYS.HIDE_COACH_MARK);
    } else {
      store.setItem(STORAGE_KEYS.HIDE_COACH_MARK, '0');
    }
  }

  function readTranslationsMap(customStore) {
    const store = getStore(customStore);
    try {
      const raw = readWithMigration(store, 'TRANSLATIONS');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeTranslationsMap(map, customStore) {
    getStore(customStore).setItem(STORAGE_KEYS.TRANSLATIONS, JSON.stringify(map || {}));
  }

  function getLessonRecord(lessonId, customStore) {
    const map = readTranslationsMap(customStore);
    return map[lessonId] || null;
  }

  function saveLessonRecord(
    { lesson, englishTranslation, status = 'draft', evaluation = null, model = null, recordAttempt = false },
    customStore
  ) {
    const map = readTranslationsMap(customStore);
    const now = new Date().toISOString();
    const existing = map[lesson.id] || {
      lessonId: lesson.id,
      topicId: lesson.topicId,
      level: lesson.level,
      title: lesson.title,
      createdAt: now,
      updatedAt: now,
      latestDraft: '',
      bestScore: null,
      attempts: []
    };

    existing.topicId = lesson.topicId;
    existing.level = lesson.level;
    existing.title = lesson.title;
    existing.updatedAt = now;
    existing.latestDraft = englishTranslation;

    if (recordAttempt || status === 'evaluated') {
      existing.attempts = [
        {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: now,
          status,
          englishTranslation,
          wordCount: utils.countWords(englishTranslation),
          model: model || null,
          evaluation: evaluation || null
        },
        ...(existing.attempts || [])
      ];
    }

    const evaluatedScores = (existing.attempts || [])
      .map((a) => (a.evaluation && typeof a.evaluation.overallScore === 'number' ? a.evaluation.overallScore : null))
      .filter((s) => s !== null);
    existing.bestScore = evaluatedScores.length > 0 ? Math.max(...evaluatedScores) : existing.bestScore;

    map[lesson.id] = existing;
    writeTranslationsMap(map, customStore);
    return existing;
  }

  function deleteLessonRecord(
    lessonId,
    { attemptId = null, attemptIndex = null, scope = 'all' } = {},
    customStore
  ) {
    const map = readTranslationsMap(customStore);
    const existing = map[lessonId];
    if (!existing) {
      return { deleted: false, record: null };
    }

    if (attemptId) {
      const before = (existing.attempts || []).length;
      existing.attempts = (existing.attempts || []).filter((a) => a.id !== attemptId);
      if (existing.attempts.length === before) {
        return { deleted: false, record: existing };
      }
    } else if (Number.isInteger(attemptIndex) && attemptIndex >= 0) {
      const attempts = existing.attempts || [];
      if (attemptIndex >= attempts.length) {
        return { deleted: false, record: existing };
      }
      existing.attempts = attempts.filter((_, idx) => idx !== attemptIndex);
    } else if (scope === 'drafts') {
      const before = (existing.attempts || []).length;
      existing.attempts = (existing.attempts || []).filter((a) => a.status !== 'draft');
      if (existing.attempts.length === before && !existing.latestDraft) {
        return { deleted: false, record: existing };
      }
    } else {
      delete map[lessonId];
      writeTranslationsMap(map, customStore);
      return { deleted: true, record: null };
    }

    if (!existing.attempts || existing.attempts.length === 0) {
      delete map[lessonId];
      writeTranslationsMap(map, customStore);
      return { deleted: true, record: null };
    }

    existing.updatedAt = new Date().toISOString();
    existing.latestDraft = existing.attempts[0]?.englishTranslation || '';
    const evaluatedScores = existing.attempts
      .map((a) => (a.evaluation && typeof a.evaluation.overallScore === 'number' ? a.evaluation.overallScore : null))
      .filter((s) => s !== null);
    existing.bestScore = evaluatedScores.length > 0 ? Math.max(...evaluatedScores) : null;

    map[lessonId] = existing;
    writeTranslationsMap(map, customStore);
    return { deleted: true, record: existing };
  }

  function attachProgressToLessons(lessonsData, customStore) {
    const savedMap = readTranslationsMap(customStore);
    const lessons = (lessonsData.lessons || []).map((lesson) => {
      const saved = savedMap[lesson.id];
      return {
        ...lesson,
        wordCount: lesson.wordCount || utils.countWords(lesson.vietnameseText),
        translationState: saved
          ? {
              hasDraft: Boolean(saved.latestDraft && saved.latestDraft.trim()),
              attemptCount: (saved.attempts || []).length,
              bestScore: saved.bestScore,
              updatedAt: saved.updatedAt
            }
          : {
              hasDraft: false,
              attemptCount: 0,
              bestScore: null,
              updatedAt: null
            }
      };
    });
    return { ...lessonsData, lessons };
  }

  return {
    STORAGE_KEYS,
    readAiSettings,
    saveAiSettings,
    shouldShowCoachMark,
    setHideCoachMark,
    getLessonRecord,
    saveLessonRecord,
    deleteLessonRecord,
    attachProgressToLessons
  };
});
