import api from '@/lib/axios';

export const isEventOnline = (reg) => {
  if (!reg) return false;
  if (reg.isOnline === true) return true;
  if (reg.onlinePlatform) return true;
  const venue = (reg.eventVenue || reg.venue || reg.event?.venue || '').toLowerCase();
  const title = (reg.eventTitle || reg.event?.title || '').toLowerCase();
  const address = (reg.eventAddress || reg.address || reg.event?.address || '').toLowerCase();
  return (
    venue.includes('trực tuyến') ||
    venue.includes('online') ||
    venue.includes('zoom') ||
    venue.includes('teams') ||
    venue.includes('meet') ||
    title.includes('trực tuyến') ||
    title.includes('online') ||
    title.includes('webinar') ||
    address.includes('trực tuyến') ||
    address.includes('online')
  );
};

export const ticketService = {
  getTakenSeats: (eventId) =>
    api.get(`/tickets/events/${encodeURIComponent(eventId)}/taken-seats`),
  getDynamicQr: (ticketId) => api.get(`/tickets/${encodeURIComponent(ticketId)}/dynamic-qr`),
  getGuestQr: (t) =>
    api.get('/tickets/guest-qr', {
      params: { t },
      skipAuthRefresh: true,
    }),
  transferTicket: (ticketCode, data) => api.post(`/tickets/${ticketCode}/transfer`, data),
  revokeTransfer: (ticketCode, data) => api.post(`/tickets/${ticketCode}/revoke-transfer`, data || {}),
  getGuestStatus: (ticketCode, email) =>
    api.get(`/tickets/${encodeURIComponent(ticketCode)}/guest-status`, {
      params: { email },
      skipAuthRefresh: true
    }),
};

export const syncOnlineTicketAssignments = async (registration, currentUser) => {
  if (!registration || !registration.id) return { success: true, count: 0 };

  // Only apply to Online events! Offline events are kept as-is (quét chung tại cổng).
  if (!isEventOnline(registration)) {
    return { success: true, count: 0, isOnline: false };
  }

  const registrationId = registration.id;
  const key = `ticket_assignments_${registrationId}`;
  let companions = [];
  try {
    companions = JSON.parse(localStorage.getItem(key) || '[]');
  } catch {
    companions = [];
  }

  if (!Array.isArray(companions) || companions.length === 0) {
    return { success: true, count: 0 };
  }

  const tickets = Array.isArray(registration.tickets) ? registration.tickets : [];
  if (tickets.length === 0) {
    return { success: true, count: 0 };
  }

  const buyerEmail = (
    currentUser?.email ||
    registration.attendeeEmail ||
    registration.userEmail ||
    ''
  ).toLowerCase().trim();

  const senderName =
    currentUser?.fullName ||
    currentUser?.name ||
    registration.attendeeName ||
    'Người mua vé';

  const eventTitle =
    registration.eventTitle ||
    registration.event?.title ||
    'Sự kiện trực tuyến';

  const venue =
    registration.eventVenue ||
    registration.venue ||
    registration.event?.venue ||
    'Trực tuyến (Online)';

  const address =
    registration.eventAddress ||
    registration.address ||
    registration.event?.address ||
    '';

  const startDate =
    registration.eventStartDate ||
    registration.startDate ||
    registration.event?.startDate ||
    '';

  const eventId =
    registration.eventId ||
    registration.event?.id ||
    '';

  let transferredCount = 0;

  for (let idx = 0; idx < companions.length; idx++) {
    const comp = companions[idx];
    const ticketIdx = comp.ticketIndex !== undefined ? comp.ticketIndex : idx;
    const ticket = tickets[ticketIdx];
    if (!ticket || !ticket.ticketCode) continue;

    const targetEmail = (comp.email || '').toLowerCase().trim();
    const targetName = (comp.name || '').trim();
    if (!targetEmail) continue;

    // If already matching ticket.holderEmail on backend
    const currentHolder = (ticket.holderEmail || '').toLowerCase().trim();
    if (currentHolder === targetEmail) {
      continue;
    }

    // If this ticket is for the buyer themselves, buyer already has it and receives registration email
    if (targetEmail === buyerEmail) {
      continue;
    }

    // Avoid duplicate in-flight transfers
    const sentMarkerKey = `ticket_transferred_${ticket.ticketCode}_${targetEmail}`;
    if (sessionStorage.getItem(sentMarkerKey) === 'true') {
      continue;
    }

    try {
      await ticketService.transferTicket(ticket.ticketCode, {
        recipientEmail: targetEmail,
        recipientName: targetName,
        senderName: senderName,
        eventTitle: eventTitle,
        venue: venue,
        address: address,
        startDate: startDate,
        seatNumber: ticket.seatNumber || comp.seat || '',
        isOnline: true,
        eventId: eventId
      });

      sessionStorage.setItem(sentMarkerKey, 'true');
      ticket.holderEmail = targetEmail;
      ticket.holderName = targetName;
      transferredCount++;
    } catch (err) {
      console.warn(`Could not auto-transfer online ticket ${ticket.ticketCode} to ${targetEmail}:`, err);
    }
  }

  return { success: true, count: transferredCount, isOnline: true };
};
