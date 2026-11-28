(function initAppFeedback(root, factory) {
  const storage = typeof require === 'function' ? require('./storage') : root.AppStorage;
  const api = factory(storage, root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.AppFeedback = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, (storage, root) => {
  function compressFeedbackImage(file, { maxDimension = 1280, quality = 0.82 } = {}) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        reject(new Error('Chỉ hỗ trợ tệp hình ảnh (PNG, JPG, WebP).'));
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'));
        img.onload = () => {
          const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);

          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          if (dataUrl.length > 900000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          }
          const commaIdx = dataUrl.indexOf(',');
          const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
          const sizeBytes = Math.round((base64.length * 3) / 4);
          const safeName = (file.name || `screenshot-${Date.now()}.jpg`).replace(/\.[^.]+$/, '') + '.jpg';

          resolve({
            id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: safeName,
            mimeType: 'image/jpeg',
            base64,
            dataUrl,
            sizeBytes
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function submitFeedback(payload, { fetchFn = globalThis.fetch, config = root.APP_CONFIG, store = globalThis.localStorage } = {}) {
    if (payload.website && String(payload.website).trim()) {
      return { ok: true, ignored: true };
    }

    const message = String(payload.message || '').trim();
    if (message.length < 5 || message.length > 1500) {
      throw new Error('Nội dung góp ý phải từ 5 đến 1500 ký tự.');
    }

    const cooldownMs = Number(config?.feedbackCooldownMs) || 45000;
    const lastSent = Number(store.getItem(storage.STORAGE_KEYS.FEEDBACK_LAST_AT) || '0');
    const remainingMs = cooldownMs - (Date.now() - lastSent);
    if (remainingMs > 0) {
      throw new Error(`Vui lòng đợi ${Math.ceil(remainingMs / 1000)} giây trước khi gửi góp ý tiếp theo.`);
    }

    const endpoint = typeof config?.feedbackEndpoint === 'string' ? config.feedbackEndpoint.trim() : '';
    if (!endpoint) {
      throw new Error('Chưa gắn URL Google Apps Script vào feedbackEndpoint trong js/config.js.');
    }

    const wirePayload = {
      type: payload.type || 'suggestion',
      typeLabel: payload.typeLabel || 'Góp ý',
      message,
      contact: String(payload.contact || '').trim(),
      context: payload.context || null,
      images: (payload.images || []).slice(0, Number(config?.feedbackMaxImages) || 2).map((img) => ({
        name: img.name,
        mimeType: img.mimeType,
        base64: img.base64
      })),
      submittedAt: new Date().toISOString()
    };

    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(wirePayload)
    });

    const text = await res.text();
    let parsed = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = {};
    }

    if (!res.ok || parsed.ok === false) {
      throw new Error(parsed.error || 'Không thể gửi góp ý tới Google Apps Script.');
    }

    store.setItem(storage.STORAGE_KEYS.FEEDBACK_LAST_AT, String(Date.now()));
    return { ok: true, ...parsed };
  }

  return {
    compressFeedbackImage,
    submitFeedback
  };
});
