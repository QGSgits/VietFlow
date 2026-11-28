(function initAppUtils(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.AppUtils = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, () => {
  function countWords(text) {
    if (!text || typeof text !== 'string') return 0;
    const trimmed = text.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  function getLevelClass(level) {
    const normalized = String(level || '').toUpperCase();
    if (normalized.startsWith('B2')) return 'level-b2';
    if (normalized.startsWith('B1')) return 'level-b1';
    return 'level-a2';
  }

  return {
    countWords,
    escapeHtml,
    formatDate,
    getLevelClass
  };
});
