export const formatVendorSlaBadge = (responseRateOrMetrics = 100, avgResponseMinutes = null) => {
  let rawRate = responseRateOrMetrics;
  let rawMins = avgResponseMinutes;

  if (responseRateOrMetrics && typeof responseRateOrMetrics === 'object') {
    rawRate =
      responseRateOrMetrics.vendorResponseRate ??
      responseRateOrMetrics.responseRate ??
      responseRateOrMetrics.response_rate ??
      responseRateOrMetrics.response_rate_pct;
    rawMins =
      responseRateOrMetrics.vendorAvgResponseMinutes ??
      responseRateOrMetrics.avgResponseMinutes ??
      responseRateOrMetrics.avg_response_minutes ??
      (responseRateOrMetrics.avg_response_seconds !== null &&
      responseRateOrMetrics.avg_response_seconds !== undefined &&
      Number.isFinite(Number(responseRateOrMetrics.avg_response_seconds))
        ? Number(responseRateOrMetrics.avg_response_seconds) / 60
        : null);
  }

  const rate =
    rawRate !== null && rawRate !== undefined && Number.isFinite(Number(rawRate))
      ? Math.round(Number(rawRate))
      : 100;
  const mins =
    rawMins !== null && rawMins !== undefined && Number.isFinite(Number(rawMins))
      ? Math.max(1, Math.round(Number(rawMins)))
      : null;

  if (mins !== null) {
    if (mins < 60) {
      return `Phản hồi TB ${mins} phút • Đúng hạn 24h: ${rate}%`;
    }
    const hours = Math.max(1, Math.round(mins / 60));
    return `Phản hồi TB ~${hours} giờ • Đúng hạn 24h: ${rate}%`;
  }
  return `Phản hồi đúng hạn 24h: ${rate}%`;
};

export const mapSlaTracker = (rawConv, previousConv = null) => {
  if (!rawConv || typeof rawConv !== 'object') {
    return previousConv?.slaTracker || null;
  }

  const hasExplicitSla = Object.prototype.hasOwnProperty.call(rawConv, 'sla_tracker');
  if (!hasExplicitSla) {
    return previousConv?.slaTracker || null;
  }

  const rawSla = rawConv.sla_tracker;
  if (!rawSla || typeof rawSla !== 'object') {
    return null;
  }

  return {
    status: rawSla.status || 'PENDING',
    firstInquiryAt: rawSla.first_inquiry_at ?? rawSla.firstInquiryAt ?? null,
    deadlineAt: rawSla.deadline_at ?? rawSla.deadlineAt ?? null,
    firstResponseAt: rawSla.first_response_at ?? rawSla.firstResponseAt ?? null,
    responseSeconds:
      rawSla.response_seconds !== undefined && rawSla.response_seconds !== null
        ? Number(rawSla.response_seconds)
        : rawSla.responseSeconds !== undefined && rawSla.responseSeconds !== null
        ? Number(rawSla.responseSeconds)
        : null,
  };
};

export const computeEffectiveConversationSla = (conversation, nowMs = Date.now()) => {
  if (!conversation || !['SERVICE', 'BOOKING', 'RFP'].includes(conversation.contextType)) {
    return null;
  }

  const tracker = conversation.slaTracker;
  if (!tracker || typeof tracker !== 'object') {
    return null;
  }

  const status = String(tracker.status || '').toUpperCase();
  if (!status || status === 'CANCELLED_SPAM') {
    return null;
  }

  const responseMinutes =
    tracker.responseSeconds !== null &&
    tracker.responseSeconds !== undefined &&
    Number.isFinite(Number(tracker.responseSeconds))
      ? Math.max(1, Math.round(Number(tracker.responseSeconds) / 60))
      : null;

  if (status === 'WITHIN_SLA') {
    return {
      status: 'WITHIN_SLA',
      responseMinutes,
    };
  }

  if (status === 'RESPONDED_LATE') {
    return {
      status: 'RESPONDED_LATE',
      responseMinutes,
    };
  }

  if (status === 'EXPIRED_UNANSWERED' || status === 'EXPIRED') {
    return {
      status: 'EXPIRED_UNANSWERED',
      remainingMs: 0,
      percentRemaining: 0,
    };
  }

  if (status !== 'PENDING') {
    return null;
  }

  const startMs = tracker.firstInquiryAt ? new Date(tracker.firstInquiryAt).getTime() : NaN;
  const deadlineMs = tracker.deadlineAt ? new Date(tracker.deadlineAt).getTime() : NaN;
  if (!Number.isFinite(startMs) || !Number.isFinite(deadlineMs)) {
    return null;
  }

  if (tracker.firstResponseAt) {
    const responseMs = new Date(tracker.firstResponseAt).getTime();
    if (Number.isFinite(responseMs) && responseMs > deadlineMs) {
      return {
        status: 'RESPONDED_LATE',
        responseMinutes,
      };
    }
    return {
      status: 'WITHIN_SLA',
      responseMinutes,
    };
  }

  const remainingMs = deadlineMs - nowMs;
  if (remainingMs <= 0) {
    return {
      status: 'EXPIRED_UNANSWERED',
      remainingMs: 0,
      percentRemaining: 0,
    };
  }

  const totalWindowMs = Math.max(1, deadlineMs - startMs);
  const percentRemaining = Math.max(0, Math.min(100, Math.round((remainingMs / totalWindowMs) * 100)));
  const hoursLeft = Math.floor(remainingMs / 3600000);
  const minsLeft = Math.floor((remainingMs % 3600000) / 60000);

  return {
    status: 'PENDING',
    remainingMs,
    percentRemaining,
    hoursLeft,
    minsLeft,
  };
};

