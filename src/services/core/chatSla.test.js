import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatVendorSlaBadge,
  mapSlaTracker,
  computeEffectiveConversationSla,
} from './chatSla.js';

test('formatVendorSlaBadge separates average response time from 24h on-time response rate', () => {
  assert.equal(
    formatVendorSlaBadge(99, 15),
    'Phản hồi TB 15 phút • Đúng hạn 24h: 99%'
  );
  assert.equal(
    formatVendorSlaBadge(95, 125),
    'Phản hồi TB ~2 giờ • Đúng hạn 24h: 95%'
  );
  assert.equal(
    formatVendorSlaBadge(88, null),
    'Phản hồi đúng hạn 24h: 88%'
  );
  assert.equal(
    formatVendorSlaBadge({ vendorResponseRate: 92.4, vendorAvgResponseMinutes: 18 }),
    'Phản hồi TB 18 phút • Đúng hạn 24h: 92%'
  );
});

test('computeEffectiveConversationSla distinguishes WITHIN_SLA, RESPONDED_LATE, EXPIRED_UNANSWERED, and CANCELLED_SPAM', () => {
  const baseConv = {
    id: 'conv-1',
    contextType: 'SERVICE',
  };

  assert.deepEqual(
    computeEffectiveConversationSla({
      ...baseConv,
      slaTracker: {
        status: 'WITHIN_SLA',
        firstInquiryAt: '2026-11-10T00:00:00.000Z',
        deadlineAt: '2026-11-11T00:00:00.000Z',
        firstResponseAt: '2026-11-10T00:15:00.000Z',
        responseSeconds: 900,
      },
    }),
    {
      status: 'WITHIN_SLA',
      responseMinutes: 15,
    }
  );

  assert.deepEqual(
    computeEffectiveConversationSla({
      ...baseConv,
      slaTracker: {
        status: 'RESPONDED_LATE',
        firstInquiryAt: '2026-11-08T00:00:00.000Z',
        deadlineAt: '2026-11-09T00:00:00.000Z',
        firstResponseAt: '2026-11-09T02:00:00.000Z',
        responseSeconds: 93600,
      },
    }),
    {
      status: 'RESPONDED_LATE',
      responseMinutes: 1560,
    }
  );

  assert.equal(
    computeEffectiveConversationSla({
      ...baseConv,
      slaTracker: {
        status: 'CANCELLED_SPAM',
        firstInquiryAt: '2026-11-10T00:00:00.000Z',
        deadlineAt: '2026-11-11T00:00:00.000Z',
        firstResponseAt: null,
        responseSeconds: null,
      },
    }),
    null
  );

  assert.deepEqual(
    computeEffectiveConversationSla({
      ...baseConv,
      slaTracker: {
        status: 'EXPIRED_UNANSWERED',
        firstInquiryAt: '2026-11-08T00:00:00.000Z',
        deadlineAt: '2026-11-09T00:00:00.000Z',
        firstResponseAt: null,
        responseSeconds: null,
      },
    }),
    {
      status: 'EXPIRED_UNANSWERED',
      remainingMs: 0,
      percentRemaining: 0,
    }
  );
});

test('computeEffectiveConversationSla does not infer SLA from messages when slaTracker is absent', () => {
  const unTrackedServiceConv = {
    id: 'conv-legacy',
    contextType: 'SERVICE',
    slaTracker: null,
    messages: [
      {
        id: 'm1',
        senderRole: 'ORGANIZER',
        kind: 'TEXT',
        createdAt: '2026-11-10T00:00:00.000Z',
      },
    ],
  };

  assert.equal(computeEffectiveConversationSla(unTrackedServiceConv), null);

  const eventConv = {
    id: 'conv-event',
    contextType: 'EVENT',
    slaTracker: {
      status: 'PENDING',
      firstInquiryAt: '2026-11-10T00:00:00.000Z',
      deadlineAt: '2026-11-11T00:00:00.000Z',
    },
  };
  assert.equal(computeEffectiveConversationSla(eventConv), null);
});

test('computeEffectiveConversationSla computes PENDING countdown and transitions to EXPIRED_UNANSWERED past deadline', () => {
  const conv = {
    id: 'conv-pending',
    contextType: 'BOOKING',
    slaTracker: mapSlaTracker({
      sla_tracker: {
        status: 'PENDING',
        first_inquiry_at: '2026-11-10T00:00:00.000Z',
        deadline_at: '2026-11-11T00:00:00.000Z',
        first_response_at: null,
        response_seconds: null,
      },
    }),
  };

  const halfWayMs = new Date('2026-11-10T12:00:00.000Z').getTime();
  const pendingState = computeEffectiveConversationSla(conv, halfWayMs);
  assert.equal(pendingState.status, 'PENDING');
  assert.equal(pendingState.hoursLeft, 12);
  assert.equal(pendingState.minsLeft, 0);
  assert.equal(pendingState.percentRemaining, 50);

  const afterDeadlineMs = new Date('2026-11-11T00:01:00.000Z').getTime();
  assert.deepEqual(computeEffectiveConversationSla(conv, afterDeadlineMs), {
    status: 'EXPIRED_UNANSWERED',
    remainingMs: 0,
    percentRemaining: 0,
  });
});

