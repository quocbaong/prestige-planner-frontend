// Attendee-facing Vietnamese for the conflict codes the ticket and order services
// emit when a ticket limit blocks a registration.
//
// ticket-service sends the distinguishing code in the response body's `code` field
// (see its TicketConflictException); the axios response interceptor in ./axios
// normalises that onto `error.apiError.code`. Anything not listed here falls back to
// the server's own message, so an unmapped code degrades to today's behaviour rather
// than to a blank error.
const CONFLICT_MESSAGES = {
  TICKETS_UNAVAILABLE: 'Không còn đủ vé cho loại vé bạn chọn.',
  MAX_PER_ORDER_EXCEEDED: 'Bạn đã chọn quá số vé tối đa cho phép trong một đơn.',
  TICKETS_NOT_ON_SALE: 'Loại vé này hiện không mở bán.',
  ATTENDEE_LIMIT_EXCEEDED: 'Sự kiện đã đạt số người tham dự tối đa.',
  FULFILLMENT_CAPACITY_CONFLICT: 'Không còn đủ vé để hoàn tất đăng ký. Vui lòng chọn lại số lượng.',
  TICKET_ISSUANCE_PAYLOAD_MISMATCH: 'Đăng ký chưa hoàn tất. Vui lòng thử lại.',
  SEAT_ALREADY_TAKEN: 'Một số ghế bạn chọn đã có người đặt trước. Vui lòng chọn ghế khác.',
  SEAT_SELECTION_REQUIRED: 'Sự kiện này yêu cầu chọn vị trí ghế trên sơ đồ trước khi đặt vé.',
  SEAT_COUNT_MISMATCH: 'Số lượng ghế đã chọn không khớp với số lượng vé.',
  SEAT_UNAVAILABLE: 'Ghế bạn chọn hiện không mở bán.',
  SEAT_TIER_MISMATCH: 'Ghế bạn chọn không thuộc hạng vé tương ứng.',
  SEAT_INVALID: 'Thông tin ghế không hợp lệ.',
  // 503 from order-service: ticket or payment service too slow or down; the booking was rolled back.
  ORDER_DEPENDENCY_UNAVAILABLE: 'Hệ thống đang bận, vui lòng thử lại.',
};

const isPlainObject = (value) => {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

export const normalizeApiError = (error, correlationId = null) => {
  const responseData = error?.response?.data;
  const extraFields = isPlainObject(responseData) ? responseData : {};
  const message = responseData?.message || responseData?.error || error?.message || 'Request failed';
  return {
    ...extraFields,
    status: error?.response?.status || error?.status || 0,
    code: responseData?.code || responseData?.errorCode || error?.code || 'REQUEST_FAILED',
    message,
    correlationId: correlationId || error?.correlationId || null,
    details: responseData?.details || responseData,
    error: message,
  };
};

export const apiErrorMessage = (error, fallback) => {
  const code = error?.apiError?.code || error?.response?.data?.code;
  if (code && CONFLICT_MESSAGES[code]) return CONFLICT_MESSAGES[code];
  return (
    error?.apiError?.message ||
    error?.response?.data?.error ||
    error?.response?.data?.message ||
    fallback
  );
};
