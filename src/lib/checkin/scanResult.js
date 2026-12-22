import { formatTimeHHmm } from './checkinWindow.js';

export const DUPLICATE_SCAN_WINDOW_MS = 3000;

export function mapCheckinResponse(data) {
  const holderName = data?.holderName?.trim() || 'Khách tham dự';
  const ticketTypeName = data?.ticketTypeName?.trim() || '';
  const seatLabel = data?.seatLabel?.trim() || data?.seatKey?.trim() || '';
  const detail = [holderName, ticketTypeName, seatLabel].filter(Boolean).join(' • ');

  return {
    tone: 'green',
    title: 'Mời vào',
    detail,
  };
}

function extractErrorFields(error) {
  const responseData = error?.response?.data;
  const apiError = error?.apiError;
  return {
    status: error?.response?.status ?? apiError?.status ?? error?.status ?? 0,
    code: responseData?.code ?? apiError?.code ?? error?.code ?? '',
    message: responseData?.message ?? apiError?.message ?? error?.message ?? '',
    checkedInAt: responseData?.checkedInAt ?? error?.checkedInAt ?? null,
    opensAt: responseData?.opensAt ?? error?.opensAt ?? null,
    closesAt: responseData?.closesAt ?? error?.closesAt ?? null,
  };
}

export function mapCheckinError(error) {
  const { status, code, message, checkedInAt, opensAt, closesAt } = extractErrorFields(error);

  if (code === 'TICKET_ALREADY_CHECKED_IN') {
    const hhmm = formatTimeHHmm(checkedInAt);
    return {
      tone: 'yellow',
      title: hhmm ? `Đã check-in lúc ${hhmm}` : 'Đã check-in trước đó',
      detail: 'Vé này đã được sử dụng để vào cổng',
    };
  }

  if (code === 'QR_EXPIRED') {
    return {
      tone: 'red',
      title: 'Mã QR đã hết hạn',
      detail: 'Vui lòng yêu cầu khách mở lại mã QR mới nhất',
    };
  }

  if (code === 'QR_INVALID' || code === 'TICKET_NOT_VALID') {
    return {
      tone: 'red',
      title: 'Vé không hợp lệ',
      detail: code === 'QR_INVALID'
        ? 'Mã QR không hợp lệ hoặc không thuộc sự kiện này'
        : 'Vé không ở trạng thái hợp lệ để check-in',
    };
  }

  if (code === 'CHECKIN_NOT_OPEN') {
    const hhmm = formatTimeHHmm(opensAt);
    return {
      tone: 'red',
      title: hhmm ? `Ngoài giờ check-in (mở ${hhmm})` : 'Ngoài giờ check-in',
      detail: 'Chưa đến thời gian mở cổng check-in',
    };
  }

  if (code === 'CHECKIN_CLOSED') {
    const hhmm = formatTimeHHmm(closesAt);
    return {
      tone: 'red',
      title: hhmm ? `Ngoài giờ check-in (đóng ${hhmm})` : 'Ngoài giờ check-in',
      detail: 'Đã qua thời gian check-in của sự kiện',
    };
  }

  if (code === 'EVENT_CANCELLED') {
    return {
      tone: 'red',
      title: 'Sự kiện đã huỷ',
      detail: 'Không thể soát vé cho sự kiện đã bị huỷ',
    };
  }

  if (code === 'EVENT_ONLINE') {
    return {
      tone: 'red',
      title: 'Sự kiện trực tuyến',
      detail: 'Sự kiện trực tuyến không hỗ trợ quét vé tại cổng',
    };
  }

  if (status === 403 || code === 'TICKET_ACCESS_DENIED') {
    return {
      tone: 'red',
      title: 'Không có quyền soát vé',
      detail: 'Tài khoản hiện tại không phải chủ sự kiện này',
    };
  }

  return {
    tone: 'red',
    title: 'Không thể check-in',
    detail: message || 'Vui lòng thử lại',
  };
}

export function isNetworkError(error) {
  if (!error) return false;
  if (error.response) return false;
  return (
    error.code === 'ERR_NETWORK'
    || error.code === 'ECONNABORTED'
    || error.message === 'Network Error'
    || error.apiError?.status === 0
  );
}

export function shouldIgnore(payload, last, nowMs = Date.now(), windowMs = DUPLICATE_SCAN_WINDOW_MS) {
  if (typeof payload !== 'string' || payload.trim().length === 0) {
    return true;
  }
  if (!last || typeof last.payload !== 'string' || typeof last.atMs !== 'number') {
    return false;
  }
  return last.payload === payload && (nowMs - last.atMs) < windowMs;
}
