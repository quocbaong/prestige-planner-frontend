import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAYOUT_TYPES,
  NUMBERING_MODES,
  SEAT_STATUSES,
  assignRowsToTier,
  autoDistributeTiers,
  computeSeatNumbers,
  computeSeatStats,
  generateSeatMap,
  isSeatedEvent,
  matchVenuesByLocation,
  parseGapList,
  remapSeatMapTicketTypeIds,
} from './simpleSeatMap.js';

test('generateSeatMap produces exact 300/300 seats for 15x20 Auditorium with multiple aisles and horizontal walkway', () => {
  const map = generateSeatMap({
    layoutType: LAYOUT_TYPES.AUDITORIUM,
    rowsCount: 15,
    seatsPerRow: 20,
    verticalAisles: '5, 15',
    horizontalWalkways: '8',
    stageLabel: 'BỤC GIẢNG B205',
  });
  assert.equal(map.seats.length, 300);
  assert.equal(map.seats[0].seatKey, 'A-01');
  assert.equal(map.seats[0].label, 'Hàng A - Ghế 01');
  assert.equal(map.seats[299].seatKey, 'O-20');
  // Verify vertical aisle gap between col 5 and col 6, and horizontal walkway gap between row H (idx 7) and row I (idx 8)
  assert.ok(map.seats[5].x - map.seats[4].x > 50);
  assert.ok(map.seats[8 * 20].y - map.seats[7 * 20].y > 55);
  assert.deepEqual(parseGapList('5, 15, 5, 99', 20), [5, 15]);
  assert.deepEqual(computeSeatNumbers(6, NUMBERING_MODES.CENTER_ODD_LEFT_EVEN_RIGHT), [5, 3, 1, 2, 4, 6]);
  const stats = computeSeatStats(map);
  assert.equal(stats.available, 300);
  assert.equal(stats.broken, 0);
});

test('generateSeatMap supports curved Theater and Gala round tables', () => {
  const theater = generateSeatMap({ layoutType: LAYOUT_TYPES.THEATER, rowsCount: 8, seatsPerRow: 12 });
  assert.equal(theater.seats.length, 96);

  const gala = generateSeatMap({ layoutType: LAYOUT_TYPES.GALA, tableCount: 12, seatsPerTable: 8 });
  assert.equal(gala.tables.length, 12);
  assert.equal(gala.seats.length, 96);
  assert.equal(gala.seats[0].label, 'Bàn 1 - Ghế 01');
});

test('assignRowsToTier, autoDistributeTiers, and remapSeatMapTicketTypeIds work accurately', () => {
  const map = generateSeatMap({ layoutType: LAYOUT_TYPES.AUDITORIUM, rowsCount: 4, seatsPerRow: 5 });
  map.seats[0].status = SEAT_STATUSES.BROKEN; // 19 available seats

  const ranged = assignRowsToTier(map, { startRow: 'A', endRow: 'B', ticketTypeId: 'ai-ticket-0' });
  const rangeStats = computeSeatStats(ranged);
  assert.equal(rangeStats.byTier['ai-ticket-0'], 9); // 10 - 1 broken

  // Shrinking range A-B -> A-A must release row B from that tier
  const shrunk = assignRowsToTier(ranged, { startRow: 'A', endRow: 'A', ticketTypeId: 'ai-ticket-0' });
  assert.equal(computeSeatStats(shrunk).byTier['ai-ticket-0'], 4); // 5 - 1 broken

  const distributed = autoDistributeTiers(map, [
    { id: 'ai-ticket-0', totalQuantity: 5 },
    { id: 'ai-ticket-1', totalQuantity: 15 },
  ]);
  const distStats = computeSeatStats(distributed);
  assert.equal(distStats.byTier['ai-ticket-0'] + distStats.byTier['ai-ticket-1'], 19);

  const remapped = remapSeatMapTicketTypeIds(distributed, {
    'ai-ticket-0': '11111111-1111-1111-1111-111111111111',
    'ai-ticket-1': '22222222-2222-2222-2222-222222222222',
  });
  const remappedStats = computeSeatStats(remapped);
  assert.equal(remappedStats.byTier['11111111-1111-1111-1111-111111111111'], distStats.byTier['ai-ticket-0']);
  assert.equal(remappedStats.byTier['22222222-2222-2222-2222-222222222222'], distStats.byTier['ai-ticket-1']);
});

test('matchVenuesByLocation finds surveyed venue from Step 2 text inputs and isSeatedEvent branches cleanly', () => {
  const venues = [
    { id: 'v1', name: 'Hội trường B205', city: 'TP. Hồ Chí Minh', address: '268 Lý Thường Kiệt' },
    { id: 'v2', name: 'Nhà hát Lớn', city: 'Hà Nội', address: '1 Tràng Tiền' },
  ];
  const matched = matchVenuesByLocation(venues, { venue: 'hoi truong b205', city: 'Ho Chi Minh' });
  assert.equal(matched[0].id, 'v1');

  assert.equal(isSeatedEvent({ eventFormat: 'ONLINE', seatMap: { seats: [{ seatKey: 'A-01' }] } }), false);
  assert.equal(isSeatedEvent({ eventFormat: 'OFFLINE', seatMap: null }), false);
  assert.equal(isSeatedEvent({ eventFormat: 'OFFLINE', seatMap: { seats: [{ seatKey: 'A-01' }] } }), true);
});

