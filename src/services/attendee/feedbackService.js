import api from '@/lib/axios';
import { notificationService } from '@/services/core/notificationService';

const LOCAL_STORAGE_KEY = 'prestige_platform_feedbacks';
const LOGS_STORAGE_KEY = 'prestige_platform_feedback_logs';

const CATEGORIES = [
  { key: 'TECH_ISSUE', label: 'KỸ THUẬT' },
  { key: 'PAYMENT', label: 'THANH TOÁN' },
  { key: 'CONTENT_REPORT', label: 'VI PHẠM' },
  { key: 'SERVICE_ORDER', label: 'DỊCH VỤ' },
  { key: 'SUGGESTION', label: 'GÓP Ý' },
  { key: 'OTHER', label: 'HỖ TRỢ' }
];

const matchesCat = (itemCategory, targetKey) => {
  const c = (itemCategory || '').toUpperCase();
  switch (targetKey) {
    case 'TECH_ISSUE':
      return c === 'TECH_ISSUE' || c === 'KỸ THUẬT' || c.includes('TECH');
    case 'PAYMENT':
      return c === 'PAYMENT' || c === 'THANH TOÁN' || c.includes('PAY');
    case 'CONTENT_REPORT':
      return c === 'CONTENT_REPORT' || c === 'VI PHẠM' || c === 'VIOLATION' || c.includes('REPORT');
    case 'SERVICE_ORDER':
      return c === 'SERVICE_ORDER' || c === 'DỊCH VỤ' || c.includes('SERVICE') || c.includes('ORDER');
    case 'SUGGESTION':
      return c === 'SUGGESTION' || c === 'GÓP Ý' || c.includes('SUGGEST');
    case 'OTHER':
    default:
      return c === 'OTHER' || c === 'HỖ TRỢ' || (!['TECH_ISSUE', 'PAYMENT', 'CONTENT_REPORT', 'SERVICE_ORDER', 'SUGGESTION'].some(k => matchesCat(c, k)));
  }
};

const computeTrends = (items) => {
  return CATEGORIES.map(cat => ({
    category: cat.label,
    count: items.filter(i => matchesCat(i.category, cat.key)).length
  }));
};

const computeSentiment = (items) => {
  const total = items.length;
  if (total === 0) {
    return { positive: 0, neutral: 0, negative: 0 };
  }
  const positive = items.filter(i => (i.sentiment || '').toLowerCase().includes('tích cực') || (i.sentiment || '').toLowerCase() === 'positive').length;
  const negative = items.filter(i => (i.sentiment || '').toLowerCase().includes('tiêu cực') || (i.sentiment || '').toLowerCase() === 'negative').length;
  const neutral = total - positive - negative;
  return {
    positive: Math.round((positive * 100) / total),
    neutral: Math.max(0, 100 - Math.round((positive * 100) / total) - Math.round((negative * 100) / total)),
    negative: Math.round((negative * 100) / total)
  };
};

export const feedbackService = {
  getPage: async () => {
    let remoteItems = [];
    let remoteLogs = [];

    try {
      const res = await api.get('/admin/feedback');
      if (res.data) {
        if (Array.isArray(res.data.items)) remoteItems = res.data.items;
        if (Array.isArray(res.data.logs)) remoteLogs = res.data.logs;
      }
    } catch {
      // Backend offline or mock fallback
    }

    const localFeedbacks = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '[]');
    const storedLogs = JSON.parse(localStorage.getItem(LOGS_STORAGE_KEY) || '[]');

    const existingIds = new Set(remoteItems.map(i => i.id));
    const addedLocal = localFeedbacks.filter(i => !existingIds.has(i.id));
    const mergedItems = [...addedLocal, ...remoteItems];

    // Compute logs from resolved items and stored logs
    const itemLogs = mergedItems
      .filter(i => i.adminReply)
      .map(i => ({
        sender: 'ADMIN',
        receiver: i.username || '@user',
        message: i.adminReply,
        timeText: i.timeText || 'Gần đây',
        logType: 'user'
      }));

    const combinedLogs = [...storedLogs, ...itemLogs, ...remoteLogs];
    const uniqueLogs = combinedLogs.filter((log, idx, self) =>
      idx === self.findIndex(l => l.sender === log.sender && l.receiver === log.receiver && l.message === log.message)
    );

    const sentiment = computeSentiment(mergedItems);
    const trendsThisMonth = computeTrends(mergedItems);

    return {
      data: {
        items: mergedItems,
        sentiment,
        trendsThisMonth,
        trendsLastMonth: trendsThisMonth.map(t => ({ ...t, count: Math.max(0, Math.floor(t.count * 0.8)) })),
        logs: uniqueLogs
      }
    };
  },

  create: async (ticket) => {
    const list = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '[]');
    const existingIndex = list.findIndex(i => i.id === ticket.id);
    if (existingIndex >= 0) {
      list[existingIndex] = ticket;
    } else {
      list.unshift(ticket);
    }
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));

    try {
      const res = await api.post('/users/feedback', ticket);
      return res;
    } catch {
      return { data: { success: true, item: ticket } };
    }
  },

  action: async (data) => {
    const list = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '[]');
    let targetItem = data.item || null;

    const nextStatus = data.actionType === 'TRANSFER_TECH' ? 'IN_PROGRESS'
      : data.actionType === 'WARN' ? 'WARNED'
      : data.actionType === 'HIDE' ? 'HIDDEN'
      : 'RESOLVED';

    let itemFound = false;
    const updated = list.map(item => {
      if (item.id === data.feedbackId) {
        itemFound = true;
        targetItem = item;
        return {
          ...item,
          status: nextStatus,
          adminReply: data.replyText || (data.actionType === 'APPROVE' ? 'Đã giải quyết yêu cầu' : item.adminReply)
        };
      }
      return item;
    });

    if (!itemFound && targetItem) {
      updated.unshift({
        ...targetItem,
        status: nextStatus,
        adminReply: data.replyText || (data.actionType === 'APPROVE' ? 'Đã giải quyết yêu cầu' : '')
      });
    }

    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));

    // Save action log
    const storedLogs = JSON.parse(localStorage.getItem(LOGS_STORAGE_KEY) || '[]');
    const newLog = {
      sender: 'ADMIN',
      receiver: targetItem?.username || '@user',
      message: data.replyText || (
        data.actionType === 'TRANSFER_TECH' ? 'Đã chuyển báo cáo sự cố sang Đội ngũ Kỹ thuật' :
        data.actionType === 'WARN' ? 'Gửi cảnh báo vi phạm tới người dùng' :
        data.actionType === 'HIDE' ? 'Đã ẩn nội dung vi phạm khỏi hệ thống' :
        'Đã xử lý và giải quyết phản hồi thành công'
      ),
      timeText: 'Vừa xong',
      logType: data.actionType === 'WARN' ? 'alert' : data.actionType === 'TRANSFER_TECH' ? 'system' : 'user'
    };
    storedLogs.unshift(newLog);
    localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(storedLogs.slice(0, 30)));

    // Create Notification on the bell for the user who sent the feedback
    const replyContent = data.replyText || (
      data.actionType === 'APPROVE' ? 'Admin đã giải quyết yêu cầu hỗ trợ của bạn.' :
      data.actionType === 'TRANSFER_TECH' ? 'Sự cố của bạn đã được chuyển đến Đội ngũ Kỹ thuật để xử lý.' :
      data.actionType === 'WARN' ? 'Tài khoản của bạn nhận được cảnh báo về nội dung phản hồi.' :
      'Admin đã tiếp nhận và phản hồi yêu cầu hỗ trợ của bạn.'
    );

    const ticketTitle = targetItem?.message
      ? `"${targetItem.message.slice(0, 40)}${targetItem.message.length > 40 ? '...' : ''}"`
      : 'Yêu cầu hỗ trợ của bạn';

    const notif = {
      id: 'notif-fb-' + Date.now(),
      type: data.actionType === 'WARN' ? 'revision' : 'approval',
      title: data.actionType === 'WARN' ? 'Cảnh báo vi phạm từ Admin' : 'Admin đã phản hồi yêu cầu hỗ trợ',
      subtitle: `Phản hồi cho ${ticketTitle}`,
      description: `Phản hồi của Admin: "${replyContent}"`,
      time: 'Vừa xong',
      date: new Date().toLocaleDateString('vi-VN'),
      actionLabel: 'XEM PHẢN HỒI',
      unread: true,
      isNew: true,
      recipient: targetItem?.username || '@attendee',
      targetRole: targetItem?.username?.replace('@', '').toUpperCase() || 'ATTENDEE',
      createdAt: new Date().toISOString()
    };

    notificationService.addNotification(notif);

    try {
      const res = await api.post('/admin/feedback/action', data);
      return res;
    } catch {
      return { data: { success: true } };
    }
  }
};
