import { toVnWallTime, vnWallTimeToIso, vnWallTimeToMs } from '../../../lib/vnTime.js';

export function briefAnswers(facts) {
  const start = toVnWallTime(facts.startDate || '');
  const end = toVnWallTime(facts.endDate || '');
  return {
    eventFormat: facts.eventFormat || '',
    startDay: start.slice(0, 10) || facts.day || '',
    endDay: end.slice(0, 10) || facts.day || '',
    startClock: start.slice(11, 16) || facts.startClock || '',
    endClock: end.slice(11, 16) || facts.endClock || '',
  };
}

export function confirmedForm(answers, needsSchedule, now = Date.now()) {
  const { eventFormat, startDay, endDay, startClock, endClock } = answers;
  const form = { eventFormat };
  if (!eventFormat) return { error: 'Sự kiện tổ chức trực tiếp hay trực tuyến?' };
  if (!needsSchedule && !(startDay && startClock && endClock)) return { form };
  if (!startDay || !startClock || !endClock) {
    return { error: 'Bổ sung ngày và giờ tổ chức để tạo lịch trình đúng khung giờ.' };
  }
  form.startDate = startDay + 'T' + startClock;
  form.endDate = (endDay || startDay) + 'T' + endClock;
  const start = vnWallTimeToMs(form.startDate);
  const end = vnWallTimeToMs(form.endDate);
  if (start === null || end === null || start >= end) {
    return { error: 'Giờ kết thúc phải sau giờ bắt đầu. Nếu qua đêm, hãy chọn ngày kết thúc tiếp theo.' };
  }
  if (start <= now) return { error: 'Vui lòng chọn thời gian bắt đầu trong tương lai.' };
  return { form };
}

export function draftTickets(generation) {
  const tiers = generation?.artifact?.ticketTypes;
  if (generation?.status !== 'SUCCEEDED' || !Array.isArray(tiers)) return [];
  return tiers.map((tier, i) => ({
    id: 'ai-ticket-' + i, fromAi: true, name: tier.name, description: '',
    price: tier.price ?? '', totalQuantity: tier.totalQuantity ?? '',
    maxPerOrder: tier.maxPerOrder ?? 5,
  }));
}

export function ticketIssue(tickets, maxAttendees) {
  const names = new Set();
  let total = 0;
  for (const ticket of tickets) {
    const name = ticket.name?.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
    if (name && names.has(name)) return 'Tên hạng vé bị trùng: ' + ticket.name.trim() + '. Vui lòng đổi tên.';
    names.add(name);
    total += Number(ticket.totalQuantity);
  }
  if (Number(maxAttendees) > 0 && total > Number(maxAttendees)) {
    return 'Tổng số vé (' + total + ') vượt sức chứa sự kiện (' + maxAttendees + '). Vui lòng giảm số vé hoặc điều chỉnh sức chứa.';
  }
  const invalid = tickets.find(t => t.fromAi && (
    !t.name?.trim() || !Number.isSafeInteger(t.price) || t.price < 0 ||
    !Number.isSafeInteger(t.totalQuantity) || t.totalQuantity <= 0 ||
    !Number.isSafeInteger(t.maxPerOrder) || t.maxPerOrder <= 0
  ));
  return invalid ? 'Kiểm tra tên, giá, số lượng và giới hạn mỗi đơn của hạng vé AI. Nhập 0 nếu miễn phí.' : '';
}

export function scheduleEdit(item, form) {
  const start = toVnWallTime(item.startTime || '');
  const end = toVnWallTime(item.endTime || '');
  const day = start.slice(0, 10) || form.startDate.slice(0, 10);
  return {
    ...item, day, endDay: end.slice(0, 10) || day,
    startTime: start.slice(11) || item.startClock || item.startTime,
    endTime: end.slice(11) || item.endClock || item.endTime,
  };
}

export function scheduleEntry(input, form) {
  const { day, endDay, startTime: startClock, endTime: endClock, ...item } = input;
  const firstDay = form.startDate.slice(0, 10);
  const date = day || firstDay;
  const last = endDay || date;
  return {
    ...item, startClock, endClock, userEdited: true,
    dayOffset: (Date.parse(date) - Date.parse(firstDay)) / 86400000,
    startTime: vnWallTimeToIso(date + 'T' + startClock),
    endTime: vnWallTimeToIso(last + 'T' + endClock),
  };
}

export function scheduleIssue(schedules, form) {
  const start = vnWallTimeToMs(form.startDate);
  const end = vnWallTimeToMs(form.endDate);
  for (const item of schedules) {
    const dated = item.startTime?.includes('T') ? item : scheduleEntry(item, form);
    const a = vnWallTimeToMs(dated.startTime);
    const b = vnWallTimeToMs(dated.endTime);
    if (start === null || end === null || a === null || b === null || a >= b || a < start || b > end) {
      return 'Hoạt động “' + item.title + '” nằm ngoài khung giờ sự kiện. Hãy sửa thời gian hoặc xóa hoạt động ở bước 3.';
    }
  }
  return '';
}
