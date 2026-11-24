export const formatNotification = (notif) => {
  if (!notif) return notif;
  const rawTitle = notif.title || '';
  const rawDesc = notif.description || notif.subtitle || notif.body || '';
  const action = notif.actionLabel || notif.data?.actionLabel || '';
  const isOnline =
    notif.isOnline === true ||
    notif.data?.isOnline === true ||
    action === 'VÀO PHÒNG CHỜ' ||
    rawTitle.toLowerCase().includes('trực tuyến') ||
    rawTitle.toLowerCase().includes('online') ||
    rawDesc.toLowerCase().includes('trực tuyến') ||
    rawDesc.toLowerCase().includes('hội thảo ai');

  const isTicketConfirm =
    notif.type === 'TICKET_CONFIRMED' ||
    notif.type === 'approval' ||
    rawTitle.toLowerCase().includes('đăng ký vé');

  if (isTicketConfirm && isOnline) {
    const match = rawDesc.match(/['"“](.+?)['"”]/);
    const eventTitle = match ? match[1] : 'Hội thảo AI';

    const title = rawTitle.includes('trực tuyến')
      ? rawTitle
      : rawTitle.replace('Đăng ký vé thành công', 'Đăng ký vé trực tuyến thành công')
                .replace('Đăng ký vé mới', 'Đăng ký vé trực tuyến mới');

    let description = rawDesc;
    if (description.includes('Vé điện tử và mã QR') || description.includes('mã QR')) {
      description = `Chúc mừng! Bạn đã đăng ký thành công vé cho sự kiện trực tuyến '${eventTitle}'. Quyền tham dự phòng chờ sự kiện đã sẵn sàng trong tài khoản của bạn.`;
    }

    const eventId = notif.eventId || notif.data?.eventId || (eventTitle.includes('Hội thảo AI') ? '57095f94-a1d3-417b-9f00-f6245dedb8ba' : null);

    return {
      ...notif,
      isOnline: true,
      title: title || 'Đăng ký vé trực tuyến thành công',
      description,
      actionLabel: 'VÀO PHÒNG CHỜ',
      eventId
    };
  }

  return notif;
};
