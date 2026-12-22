import { formatCheckedIn } from './dynamicQr.js';

export const MISSING_LINK_MESSAGE = 'Liên kết không hợp lệ hoặc đã hết hiệu lực';
export const REVOKED_LINK_MESSAGE =
  'Vé này đã được chủ sở hữu thu hồi về tài khoản chính. Mã QR động và liên kết truy cập này đã hết hiệu lực và không thể sử dụng để check-in tại cổng.';
export const NETWORK_ERROR_MESSAGE =
  'Cần kết nối mạng để tải mã QR động. Vui lòng kiểm tra kết nối và thử lại.';

function extractTicketSummary(data) {
  return {
    ticketId: data?.ticketId ?? null,
    ticketCode: data?.ticketCode ?? '',
    eventId: data?.eventId ?? null,
    ticketTypeName: data?.ticketTypeName ?? '',
    holderName: data?.holderName ?? '',
    holderEmail: data?.holderEmail ?? '',
    status: data?.status ?? '',
    checkedInAt: data?.checkedInAt ?? null,
    seatKey: data?.seatKey ?? '',
    seatLabel: data?.seatLabel ?? '',
  };
}

export function mapGuestQrResponse(data) {
  if (!data || typeof data !== 'object') {
    return {
      kind: 'INVALID',
      ticket: null,
      message: MISSING_LINK_MESSAGE,
    };
  }

  const ticket = extractTicketSummary(data);

  if (data.status === 'USED') {
    return {
      kind: 'USED',
      ticket,
      checkedInAt: data.checkedInAt ?? null,
      message: formatCheckedIn(data.checkedInAt),
    };
  }

  if (data.status === 'ACTIVE' && data.payload) {
    return {
      kind: 'ACTIVE',
      ticket,
      payload: data.payload,
      ttlSeconds: Number(data.ttlSeconds) || 0,
      expiresAt: data.expiresAt ?? null,
    };
  }

  return {
    kind: 'INVALID',
    ticket,
    message: MISSING_LINK_MESSAGE,
  };
}

export function mapGuestQrError(err) {
  const status = err?.apiError?.status ?? err?.response?.status ?? err?.status ?? 0;
  const code =
    err?.apiError?.code ??
    err?.response?.data?.code ??
    err?.response?.data?.errorCode ??
    err?.code ??
    '';

  if (
    !err ||
    status === 0 ||
    status === 429 ||
    code === 'GATEWAY_RATE_LIMITED' ||
    code === 'ERR_NETWORK' ||
    code === 'ECONNABORTED' ||
    status >= 500
  ) {
    return {
      kind: 'NETWORK',
      message: (status === 429 || code === 'GATEWAY_RATE_LIMITED')
        ? 'Hệ thống đang bận, vui lòng thử lại sau giây lát.'
        : NETWORK_ERROR_MESSAGE,
    };
  }

  if (code === 'TICKET_LINK_REVOKED' || status === 410) {
    return {
      kind: 'REVOKED',
      message: REVOKED_LINK_MESSAGE,
    };
  }

  return {
    kind: 'INVALID',
    message: MISSING_LINK_MESSAGE,
  };
}
