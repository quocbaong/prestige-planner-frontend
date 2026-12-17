// Both the event column and transaction history use the same settled amounts.
export function serviceExpenses(bookings, eventId) {
  if (!Array.isArray(bookings)) return null;
  const totals = new Map();
  const rows = [];
  for (const booking of bookings) {
    if (!booking.eventId || !booking.settledAt || booking.depositRefundedAt) continue;
    const key = String(booking.eventId);
    if (eventId != null && key !== String(eventId)) continue;
    const forfeited = booking.settlementOutcome === 'FORFEITED';
    if (!forfeited && booking.settlementOutcome !== 'SETTLED') continue;

    const add = (label, value, at, paymentId) => {
      const amount = Number(value);
      if (!at || !Number.isFinite(amount) || amount <= 0) return;
      totals.set(key, (totals.get(key) || 0) + amount);
      rows.push({
        id: paymentId || booking.id,
        bookingId: booking.id,
        type: 'Chi phí',
        amount: -amount,
        timestamp: Date.parse(at),
        date: new Date(at).toLocaleString('vi-VN'),
        description: [label, booking.serviceName, booking.eventName, booking.vendorName].filter(Boolean).join(' · '),
        paymentStatus: 'SUCCESS',
      });
    };

    add(forfeited ? 'Mất cọc' : 'Đặt cọc dịch vụ', booking.depositAmount,
      booking.depositPaidAt || booking.settledAt, booking.depositPaymentId);
    if (!forfeited) {
      add('Trích tiền vé trả dịch vụ', booking.amountFromTickets, booking.settledAt);
      add('Đóng bù dịch vụ', booking.shortfallAmount, booking.shortfallPaidAt, booking.shortfallPaymentId);
    }
  }
  return { totals, rows };
}
