/**
 * Cấu hình ứng dụng phía trình duyệt (an toàn khi công khai trên GitHub Pages).
 * - feedbackEndpoint: URL Web App của Google Apps Script để nhận góp ý + ảnh.
 * - youtubeGuideUrl: Đường dẫn video YouTube hướng dẫn thiết lập AI / sử dụng VietFlow.
 */
window.APP_CONFIG = {
  feedbackEndpoint: 'https://script.google.com/macros/s/AKfycbzSbDeymiNHi_r0CdShJrW18lg8MhgFHU4H9676M5VeUG6-yHSMWzgIgcyC0MRGfWgY3Q/exec',
  youtubeGuideUrl: 'https://www.youtube.com/results?search_query=h%C6%B0%E1%BB%9Bng+d%E1%BA%ABn+l%E1%BA%A5y+Google+AI+Studio+API+Key',
  feedbackMaxImages: 2,
  feedbackMaxImageSizeKB: 1400,
  feedbackCooldownMs: 45000
};
