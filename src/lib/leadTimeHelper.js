/**
 * Helper xử lý tính toán và ràng buộc "Thời gian chuẩn bị trước giờ G" (Lead Time / Setup Time)
 */

export const LEAD_TIME_PRESETS = [
  { value: '30 phút trước sự kiện', hours: 0.5, label: '30 phút trước sự kiện' },
  { value: '1 giờ trước sự kiện', hours: 1, label: '1 giờ trước sự kiện' },
  { value: '2 giờ trước sự kiện', hours: 2, label: '2 giờ trước sự kiện' },
  { value: '3 giờ trước sự kiện', hours: 3, label: '3 giờ trước sự kiện' },
  { value: '4 giờ trước sự kiện', hours: 4, label: '4 giờ trước sự kiện' },
  { value: '6 giờ trước sự kiện', hours: 6, label: '6 giờ trước sự kiện' },
  { value: '12 giờ trước sự kiện', hours: 12, label: '12 giờ trước sự kiện' },
  { value: '24 giờ trước sự kiện', hours: 24, label: '24 giờ trước sự kiện (1 ngày)' },
  { value: '48 giờ trước sự kiện', hours: 48, label: '48 giờ trước sự kiện (2 ngày)' },
];

/**
 * Trích xuất số giờ từ chuỗi leadTime
 * @param {string} leadTimeStr - Ví dụ: "2 giờ trước sự kiện", "1 ngày trước", "30 phút"
 * @returns {number} Số giờ (VD: 0.5, 2, 24)
 */
export const parseLeadTimeHours = (leadTimeStr) => {
  if (!leadTimeStr || typeof leadTimeStr !== 'string') return 2; // Mặc định 2 giờ nếu không có

  const trimmed = leadTimeStr.trim().toLowerCase();

  // Khớp phút (VD: 30 phút, 45 phút)
  const minuteMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:phút|mins?|minutes?)/);
  if (minuteMatch) {
    return parseFloat(minuteMatch[1]) / 60;
  }

  // Khớp ngày (VD: 1 ngày, 2 ngày, 1 day)
  const dayMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:ngày|days?)/);
  if (dayMatch) {
    return parseFloat(dayMatch[1]) * 24;
  }

  // Khớp giờ (VD: 2 giờ, 3 tiếng, 4 hours, 2h)
  const hourMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:giờ|tiếng|h|hours?)/);
  if (hourMatch) {
    return parseFloat(hourMatch[1]);
  }

  // Nếu chỉ có con số trơ trọi (VD: "2", "3")
  const numOnly = trimmed.match(/^(\d+(?:\.\d+)?)$/);
  if (numOnly) {
    return parseFloat(numOnly[1]);
  }

  return 2; // Fallback an toàn
};

/**
 * Tính toán thời điểm Vendor phải có mặt setup / bàn giao mặt bằng
 * @param {string} executionDateStr - Định dạng YYYY-MM-DD (VD: "2026-11-26")
 * @param {string} startTimeStr - Định dạng HH:mm (VD: "08:00")
 * @param {string|number} leadTime - Chuỗi lead time hoặc số giờ
 * @returns {Date|null}
 */
export const calculateSetupDateTime = (executionDateStr, startTimeStr, leadTime) => {
  if (!executionDateStr) return null;

  const timePart = startTimeStr || '08:00';
  const eventDateTime = new Date(`${executionDateStr}T${timePart}:00`);
  if (isNaN(eventDateTime.getTime())) return null;

  const leadHours = typeof leadTime === 'number' ? leadTime : parseLeadTimeHours(leadTime);
  const leadMilliseconds = leadHours * 60 * 60 * 1000;

  return new Date(eventDateTime.getTime() - leadMilliseconds);
};

/**
 * Format chuỗi ngày giờ setup để hiển thị thân thiện với người dùng
 * @param {Date} setupDateTime
 * @returns {string} Ví dụ: "06:00, ngày 26/11/2026"
 */
export const formatSetupTimeDisplay = (setupDateTime) => {
  if (!setupDateTime || isNaN(setupDateTime.getTime())) return '';

  const hours = String(setupDateTime.getHours()).padStart(2, '0');
  const minutes = String(setupDateTime.getMinutes()).padStart(2, '0');
  const day = String(setupDateTime.getDate()).padStart(2, '0');
  const month = String(setupDateTime.getMonth() + 1).padStart(2, '0');
  const year = setupDateTime.getFullYear();

  return `${hours}:${minutes}, ngày ${day}/${month}/${year}`;
};

/**
 * Kiểm tra tính hợp lệ về thời gian chuẩn bị (Validation)
 * @param {string} executionDateStr
 * @param {string} startTimeStr
 * @param {string|number} leadTime
 * @param {Date} [now] - Tuỳ chọn truyền mốc thời gian hiện tại để test
 * @returns {{ isValid: boolean, message: string, leadHours: number, setupDateTime: Date|null, setupTimeDisplay: string }}
 */
export const validateSetupTimeSufficiency = (executionDateStr, startTimeStr, leadTime, now = new Date()) => {
  const leadHours = typeof leadTime === 'number' ? leadTime : parseLeadTimeHours(leadTime);
  const setupDateTime = calculateSetupDateTime(executionDateStr, startTimeStr, leadHours);

  if (!setupDateTime) {
    return {
      isValid: false,
      message: 'Vui lòng chọn ngày và giờ bắt đầu sự kiện hợp lệ.',
      leadHours,
      setupDateTime: null,
      setupTimeDisplay: '',
    };
  }

  const setupTimeDisplay = formatSetupTimeDisplay(setupDateTime);
  const eventDateTime = new Date(`${executionDateStr}T${startTimeStr || '08:00'}:00`);
  const leadMs = leadHours * 60 * 60 * 1000;
  const earliestValidStart = new Date(now.getTime() + leadMs);
  const earliestDisplay = formatSetupTimeDisplay(earliestValidStart);
  const hoursText =
    leadHours < 1
      ? `${Math.round(leadHours * 60)} phút`
      : leadHours >= 24 && leadHours % 24 === 0
      ? `${leadHours / 24} ngày`
      : `${leadHours} giờ`;

  // So sánh với thời điểm hiện tại
  if (setupDateTime.getTime() <= now.getTime()) {
    const message =
      eventDateTime.getTime() <= now.getTime()
        ? `Thời gian bắt đầu dịch vụ đã qua! Cần đặt trước tối thiểu ${hoursText} để Nhà cung cấp chuẩn bị — thời gian bắt đầu sớm nhất có thể chọn là ${earliestDisplay}.`
        : `Không đủ thời gian chuẩn bị (${hoursText} trước giờ G)! Mốc bàn giao ${setupTimeDisplay} đã qua — vui lòng chọn giờ bắt đầu từ ${earliestDisplay} trở đi.`;
    return {
      isValid: false,
      message,
      leadHours,
      setupDateTime,
      setupTimeDisplay,
      earliestValidStart,
      earliestDisplay,
    };
  }

  return {
    isValid: true,
    message: '',
    leadHours,
    setupDateTime,
    setupTimeDisplay,
    earliestValidStart,
    earliestDisplay,
  };
};
