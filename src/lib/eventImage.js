export const resolveMediaUrl = (path, baseURL) => {
  const url = path?.trim();
  if (!url || /^https?:\/\//i.test(url)) return url;
  return new URL(url, baseURL).toString();
};

// Prefer uploaded thumbnails while retaining legacy banner-only events.
export const resolveEventImage = (event, baseURL) =>
  resolveMediaUrl(event?.thumbnailUrl?.trim() || event?.bannerUrl?.trim(), baseURL);

// Shown wherever an event or service has no image of its own, so a stock photo never passes
// for the real thing.
const placeholderImage = (label) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 450'>" +
      "<rect width='800' height='450' fill='#e2e8f0'/>" +
      "<g fill='none' stroke='#94a3b8' stroke-width='10' stroke-linejoin='round'>" +
      "<rect x='340' y='140' width='120' height='90' rx='10'/><path d='M350 220l35-35 25 25 20-20 30 30'/></g>" +
      "<text x='400' y='290' text-anchor='middle' font-family='sans-serif' font-size='30' fill='#64748b'>" +
      `${label}</text></svg>`,
  )}`;
export const EVENT_IMAGE_PLACEHOLDER = placeholderImage('Chưa có ảnh sự kiện');
export const SERVICE_IMAGE_PLACEHOLDER = placeholderImage('Chưa có ảnh dịch vụ');

export const MISSING_COVER_MESSAGE =
  'Sự kiện chưa có ảnh bìa. Hãy tải ảnh lên hoặc tạo banner bằng AI trước khi gửi duyệt.';
