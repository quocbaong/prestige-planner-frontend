import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  validateCards,
  toRoute,
  formatCardAsOf,
  cardLabels,
  answerMarkup,
  MAX_RESOURCE_CARDS,
} from './aiResourceCards.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function loadCardsFixture() {
  const filePath = join(__dirname, '..', '..', 'services', 'ai', '__fixtures__', 'ai-answer-cards.example.json');
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

test('validateCards validates committed ai-answer-cards.example.json fixture and builds allowlisted routes', () => {
  const fixture = loadCardsFixture();
  const valid = validateCards(fixture.cards);

  assert.equal(valid.length, 2);
  assert.equal(valid[0].type, 'TICKET');
  assert.equal(valid[0].routeKey, 'MY_TICKETS');
  assert.equal(toRoute(valid[0]), '/attendee/tickets?registrationId=registration-1&ticketId=ticket-1');

  assert.equal(valid[1].type, 'EVENT');
  assert.equal(valid[1].routeKey, 'EVENT_DETAILS');
  assert.equal(toRoute(valid[1]), '/attendee/events/event-1');
});

test('toRoute maps ORDER_DETAILS to /attendee/orders/:registrationId (decision 19e) and MY_TICKETS without ticketId', () => {
  const orderCard = {
    type: 'ORDER',
    resourceId: 'reg-abc-123',
    title: 'Đơn hàng #1001',
    status: 'CONFIRMED',
    asOf: '2026-11-25T10:00:00Z',
    routeKey: 'ORDER_DETAILS',
    routeParams: { registrationId: 'reg-abc-123' },
  };
  const ticketCardNoTicketId = {
    type: 'TICKET',
    resourceId: 'reg-abc-123',
    title: 'Vé tham dự',
    status: 'ACTIVE',
    asOf: '2026-11-25T10:00:00Z',
    routeKey: 'MY_TICKETS',
    routeParams: { registrationId: 'reg-abc-123' },
  };

  const validated = validateCards([orderCard, ticketCardNoTicketId]);
  assert.equal(validated.length, 2);
  assert.equal(toRoute(validated[0]), '/attendee/orders/reg-abc-123');
  assert.equal(toRoute(validated[1]), '/attendee/tickets?registrationId=reg-abc-123');
});

test('validateCards drops unknown routeKey, unknown type, and invalid titles', () => {
  const candidates = [
    {
      type: 'ORDER',
      resourceId: 'reg-1',
      title: 'Payment',
      status: 'PENDING',
      asOf: '2026-11-25T10:00:00Z',
      routeKey: 'PAYMENT_CHECKOUT',
      routeParams: { registrationId: 'reg-1' },
    },
    {
      type: 'EVENT',
      resourceId: 'ev-1',
      title: 'Unknown route',
      status: 'PUBLISHED',
      asOf: '2026-11-25T10:00:00Z',
      routeKey: 'ADMIN_EVENT_EDIT',
      routeParams: { eventId: 'ev-1' },
    },
    {
      type: 'USER',
      resourceId: 'u-1',
      title: 'Unknown type',
      status: 'ACTIVE',
      asOf: '2026-11-25T10:00:00Z',
      routeKey: 'EVENT_DETAILS',
      routeParams: { eventId: 'ev-1' },
    },
    {
      type: 'EVENT',
      resourceId: 'ev-long',
      title: 'A'.repeat(256),
      status: 'PUBLISHED',
      asOf: '2026-11-25T10:00:00Z',
      routeKey: 'EVENT_DETAILS',
      routeParams: { eventId: 'ev-long' },
    },
    {
      type: 'EVENT',
      resourceId: 'ev-ok',
      title: 'A'.repeat(255),
      status: 'PUBLISHED',
      asOf: '2026-11-25T10:00:00Z',
      routeKey: 'EVENT_DETAILS',
      routeParams: { eventId: 'ev-ok' },
    },
  ];

  const valid = validateCards(candidates);
  assert.equal(valid.length, 1);
  assert.equal(valid[0].resourceId, 'ev-ok');
});

test('validateCards and toRoute drop URL-like or malformed routeParams', () => {
  const malicious = [
    'https://evil.example/phish',
    '/attendee/orders/123',
    '../admin',
    'id?redirect=https://evil.com',
    'id with spaces',
    'a'.repeat(65),
    '',
  ];

  for (const badParam of malicious) {
    const cards = validateCards([
      {
        type: 'EVENT',
        resourceId: 'ev-1',
        title: 'Bad event',
        status: 'PUBLISHED',
        asOf: '2026-11-25T10:00:00Z',
        routeKey: 'EVENT_DETAILS',
        routeParams: { eventId: badParam },
      },
    ]);
    assert.equal(cards.length, 0, `Expected param "${badParam}" to be dropped`);
    assert.equal(
      toRoute({ routeKey: 'EVENT_DETAILS', routeParams: { eventId: badParam } }),
      null,
      `Expected toRoute to return null for "${badParam}"`
    );
  }
});

test('validateCards trims more than 10 valid cards to 10', () => {
  const fifteen = Array.from({ length: 15 }, (_, idx) => ({
    type: 'EVENT',
    resourceId: `event-${idx + 1}`,
    title: `Event ${idx + 1}`,
    status: 'PUBLISHED',
    asOf: '2026-11-25T10:00:00Z',
    routeKey: 'EVENT_DETAILS',
    routeParams: { eventId: `event-${idx + 1}` },
  }));

  const valid = validateCards(fifteen);
  assert.equal(valid.length, MAX_RESOURCE_CARDS);
  assert.equal(valid[0].resourceId, 'event-1');
  assert.equal(valid[9].resourceId, 'event-10');
});

test('validateCards strips QR, ticketCode, paymentUrl, and arbitrary URL fields; AiResourceCards renders no QR or citations', () => {
  const dirtyCard = {
    type: 'TICKET',
    resourceId: 'ticket-99',
    title: 'VIP Pass',
    status: 'ACTIVE',
    asOf: '2026-11-25T10:00:00Z',
    routeKey: 'MY_TICKETS',
    routeParams: { registrationId: 'reg-99', ticketId: 'ticket-99' },
    url: 'https://evil.example/steal',
    qr: 'SECRET_QR_TOKEN',
    qrCodeToken: 'SECRET_QR_TOKEN',
    ticketCode: 'TC-99999',
    paymentUrl: 'https://pay.example/123',
  };

  const [clean] = validateCards([dirtyCard]);
  assert.equal(clean.url, undefined);
  assert.equal(clean.qr, undefined);
  assert.equal(clean.qrCodeToken, undefined);
  assert.equal(clean.ticketCode, undefined);
  assert.equal(clean.paymentUrl, undefined);

  const componentSource = readFileSync(join(__dirname, 'AiResourceCards.jsx'), 'utf-8');
  assert.equal(/QRCode|qrCodeToken|ticketCode|paymentUrl/.test(componentSource), false);
  assert.equal(/citation|excerpt|outcome/i.test(componentSource.replace(/Never renders[^.]+\./g, '')), false);
  assert.equal(formatCardAsOf('2026-11-25T10:00:00Z').length > 0, true);
});

// Live 2026-11-25: a ticket card ("ACTIVE") and an Event card ("PUBLISHED") looked alike and
// showed raw English codes; each card now names its kind and a Vietnamese status.
test('cardLabels names the kind and translates the status per kind', () => {
  assert.deepEqual(cardLabels({ type: 'TICKET', status: 'ACTIVE' }),
    { kind: 'Vé', status: 'Còn hiệu lực' });
  assert.deepEqual(cardLabels({ type: 'EVENT', status: 'PUBLISHED' }),
    { kind: 'Sự kiện', status: 'Đã công bố' });
  assert.deepEqual(cardLabels({ type: 'ORDER', status: 'PENDING' }),
    { kind: 'Đơn hàng', status: 'Chờ thanh toán' });
  assert.equal(cardLabels({ type: 'TICKET', status: 'PENDING' }).status, 'Chờ xác nhận');
  assert.equal(cardLabels({ type: 'TICKET', status: 'SOMETHING_NEW' }).status, 'SOMETHING_NEW');
});

// Live 2026-11-26: "Bạn Test 2 (c***@example.test)" rendered as "c@example.test" and a stray "*",
// because "**" inside the masked email opened bold that closed on the next line.
test('answerMarkup keeps masked emails and never spans bold across lines', () => {
  assert.equal(
    answerMarkup('cho Bạn Test 2 (c***@example.test) lúc 23:59\n- **CK 2309 Mở soát vé**: ACTIVE'),
    'cho Bạn Test 2 (c***@example.test) lúc 23:59\n- <strong>CK 2309 Mở soát vé</strong>: ACTIVE'
  );
  assert.equal(answerMarkup('**A** và *b*'), '<strong>A</strong> và <em>b</em>');
  assert.equal(answerMarkup('`x`'), '<code>x</code>');
});
