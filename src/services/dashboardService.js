import api from '../lib/axios';

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const round2 = (value) => Math.round(value * 100) / 100;

export const emptyOrganizerTotals = () => ({
  metricsEventCount: 0,
  revenue: 0,
  confirmedCount: 0,
  registrationCount: 0,
  attendeeCount: 0,
  averageOrderValue: 0,
  completionRate: 0,
  abandonmentRate: 0,
  soldTickets: 0,
  checkedInTickets: 0,
  totalCapacity: 0,
  checkinRate: 0,
});

export const dashboardService = {
  getOrganizerFinance: () => api.get('/organizer/dashboard/finance'),
  getRevenue: (groupBy = 'month') => api.get('/organizer/dashboard/revenue', { params: { groupBy } }),
  getAdminFinance: () => api.get('/admin/dashboard/finance'),
  getEventMetrics: (eventId) => api.get(`/organizer/events/${eventId}/metrics`),
  getTicketMetrics: (eventId) => api.get(`/organizer/events/${eventId}/ticket-metrics`),
  getTicketReport: (eventId) => api.get(`/organizer/events/${eventId}/ticket-report`),
  getOrderMetrics: (eventId) => api.get(`/organizer/events/${eventId}/order-metrics`),
  getOrderReport: (eventId) => api.get(`/organizer/events/${eventId}/order-report`),

  // Tổng hợp số liệu thật của nhiều event từ order-service + ticket-service.
  // Công thức lặp lại đúng định nghĩa backend (không tự nghĩ ra cách tính khác):
  //   averageOrderValue = ΣcompletedAmount / ΣconfirmedCount
  //   completionRate    = ΣconfirmedCount / ΣregistrationCount * 100
  //   checkinRate       = ΣcheckedInTickets / ΣsoldTickets * 100
  // Không có giá trị mặc định thay thế: event nào lỗi thì bị loại khỏi tổng,
  // và metricsEventCount cho biết đã gộp được bao nhiêu event.
  getOrganizerTotals: async (eventIds = []) => {
    const ids = (eventIds || []).filter(Boolean);
    const settled = await Promise.allSettled(
      ids.flatMap((eventId) => [
        api.get(`/organizer/events/${eventId}/order-metrics`).then((res) => ({ kind: 'order', data: res.data })),
        api.get(`/organizer/events/${eventId}/ticket-metrics`).then((res) => ({ kind: 'ticket', data: res.data })),
      ])
    );

    const totals = emptyOrganizerTotals();

    settled.forEach((outcome) => {
      if (outcome.status !== 'fulfilled') return;
      const { kind, data } = outcome.value;
      if (!data) return;

      if (kind === 'order') {
        totals.revenue += toNumber(data.completedAmount);
        totals.confirmedCount += toNumber(data.confirmedCount);
        totals.registrationCount += toNumber(data.registrationCount);
        totals.attendeeCount += toNumber(data.attendeeCount);
      } else {
        totals.soldTickets += toNumber(data.soldTickets);
        totals.checkedInTickets += toNumber(data.checkedInTickets);
        totals.totalCapacity += toNumber(data.totalCapacity);
      }
      totals.metricsEventCount += 1;
    });

    totals.averageOrderValue = totals.confirmedCount === 0
      ? 0
      : round2(totals.revenue / totals.confirmedCount);
    totals.completionRate = totals.registrationCount === 0
      ? 0
      : round2((totals.confirmedCount * 100) / totals.registrationCount);
    totals.abandonmentRate = round2(100 - totals.completionRate);
    totals.checkinRate = totals.soldTickets === 0
      ? 0
      : round2((totals.checkedInTickets * 100) / totals.soldTickets);

    return totals;
  },
};

