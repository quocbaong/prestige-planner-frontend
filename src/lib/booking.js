export function bookingAvailability(event, ticketId, quantity, now = Date.now()) {
  const ticket = event?.ticketTypes?.find(item => item.id === ticketId);
  let reason = '';
  if (!event || event.isSalesActive === false) reason = 'Tạm ngưng bán vé';
  else if (event.registrationDeadline && now >= Date.parse(event.registrationDeadline)) reason = 'Đã hết hạn đăng ký';
  else if (event.startDate && now >= Date.parse(event.startDate)) reason = 'Sự kiện đã bắt đầu';
  else if (!ticket) reason = 'Vui lòng chọn loại vé';
  else if (ticket.isActive === false || (ticket.saleStartDate && now < Date.parse(ticket.saleStartDate)) ||
    (ticket.saleEndDate && now >= Date.parse(ticket.saleEndDate))) reason = 'Loại vé chưa mở bán hoặc đã ngừng bán';
  const limit = ticket ? Math.max(0, Math.min(ticket.totalQuantity - (ticket.soldQuantity || 0), ticket.maxPerOrder ?? 10)) : 0;
  if (!reason && limit === 0) reason = 'Loại vé đã hết';
  if (!reason && (!Number.isInteger(quantity) || quantity < 1 || quantity > limit)) reason = `Vui lòng chọn từ 1 đến ${limit} vé`;
  return { reason, limit, canRegister: !reason };
}

export function bookingReturnPath(from) {
  if (typeof from !== 'string') return null;
  if (/^\/(?:attendee\/)?events\/[^/?#]+(?:\/[^/?#]+)*(?:[?#].*)?$/.test(from)) return from;
  if (/^\/checkout\/[^/?#]+(?:[?#].*)?$/.test(from)) return from;
  if (/^\/payment-result(?:[?#].*)?$/.test(from)) return from;
  if (/^\/attendee\/tickets(?:[?#].*)?$/.test(from)) return from;
  return null;
}

export function resolvePayosReturn(searchParams, options = {}) {
  const {
    idParam = 'registrationId',
    fallbackId = null,
    buildTargetPath = (id) => `/checkout/${encodeURIComponent(id)}`,
    fallbackPath = '/attendee/tickets',
  } = options;

  const params =
    searchParams instanceof URLSearchParams
      ? searchParams
      : new URLSearchParams(typeof searchParams === 'string' ? searchParams : '');

  const urlId = (params.get(idParam) || '').trim();
  const storedId = typeof fallbackId === 'string' ? fallbackId.trim() : '';
  const id = urlId || storedId;

  if (!id) {
    return {
      targetPath: fallbackPath,
      payosReturn: null,
      found: false,
    };
  }

  const statuses = params.getAll('status').map((s) => s.trim().toLowerCase());
  const cancelParam = (params.get('cancel') || '').trim().toLowerCase();
  const isCancel =
    cancelParam === 'true' ||
    cancelParam === '1' ||
    statuses.some((s) => s === 'cancel' || s === 'cancelled');

  return {
    targetPath: buildTargetPath(id),
    payosReturn: isCancel ? 'cancel' : 'success',
    found: true,
  };
}
