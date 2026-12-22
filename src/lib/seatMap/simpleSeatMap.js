/**
 * Pure, dependency-free real-world Venue Survey Seat Map engine for Prestige Planner.
 * Supports 1 Venue = 1 Surveyed Seat Map with:
 * - Multiple layout geometries (AUDITORIUM straight, THEATER curved, GALA round tables)
 * - Multiple vertical aisles & horizontal walkways (đường luồng)
 * - Real-world seat numbering rules (LTR, RTL, CENTER_ODD_LEFT_EVEN_RIGHT)
 * - Stage shapes (RECT, CURVED, T_SHAPE) & draggable/configurable fixtures (FOH, PILLAR, EXIT, ENTRANCE)
 * - Multi-floor levels (Tầng 1, Ban công Tầng 2...)
 * - Per-seat physical traits (STANDARD, WHEELCHAIR, RESTRICTED_VIEW) & statuses (AVAILABLE, BROKEN, BLOCKED)
 */

export const LAYOUT_TYPES = Object.freeze({
  AUDITORIUM: 'AUDITORIUM',
  THEATER: 'THEATER',
  GALA: 'GALA',
});

export const LAYOUT_TYPE_LABELS = Object.freeze({
  AUDITORIUM: 'Hội trường hàng thẳng',
  THEATER: 'Khán phòng / Nhà hát cong',
  GALA: 'Sảnh tiệc bàn tròn (Gala)',
});

export const STAGE_SHAPES = Object.freeze({
  RECT: 'RECT',
  CURVED: 'CURVED',
  T_SHAPE: 'T_SHAPE',
});

export const STAGE_SHAPE_LABELS = Object.freeze({
  RECT: 'Sân khấu chữ nhật',
  CURVED: 'Sân khấu vòng cung',
  T_SHAPE: 'Sân khấu chữ T (Catwalk)',
});

export const NUMBERING_MODES = Object.freeze({
  LTR: 'LTR',
  RTL: 'RTL',
  CENTER_ODD_LEFT_EVEN_RIGHT: 'CENTER_ODD_LEFT_EVEN_RIGHT',
});

export const NUMBERING_MODE_LABELS = Object.freeze({
  LTR: 'Trái → Phải (1, 2, 3...)',
  RTL: 'Phải → Trái (...3, 2, 1)',
  CENTER_ODD_LEFT_EVEN_RIGHT: 'Nhà hát (Lẻ trái · Chẵn phải)',
});

export const FIXTURE_TYPES = Object.freeze({
  PILLAR: 'PILLAR',
  FOH: 'FOH',
  EXIT: 'EXIT',
  ENTRANCE: 'ENTRANCE',
});

export const FIXTURE_TYPE_LABELS = Object.freeze({
  PILLAR: 'Cột trụ',
  FOH: 'Bàn kỹ thuật (FOH)',
  EXIT: 'Lối thoát hiểm (EXIT)',
  ENTRANCE: 'Cửa vào',
});

export const SEAT_STATUSES = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  BROKEN: 'BROKEN',
  BLOCKED: 'BLOCKED',
});

export const SEAT_TRAITS = Object.freeze({
  STANDARD: 'STANDARD',
  WHEELCHAIR: 'WHEELCHAIR',
  RESTRICTED_VIEW: 'RESTRICTED_VIEW',
});

export const SEAT_TRAIT_LABELS = Object.freeze({
  STANDARD: 'Ghế tiêu chuẩn',
  WHEELCHAIR: 'Khu vực xe lăn',
  RESTRICTED_VIEW: 'Khuất tầm nhìn',
});

export const TIER_PALETTE = Object.freeze([
  '#4f46e5', // indigo
  '#059669', // emerald
  '#d97706', // amber
  '#e11d48', // rose
  '#7c3aed', // violet
  '#0284c7', // sky
  '#ea580c', // orange
  '#0d9488', // teal
]);

export function rowIndexToLabel(index) {
  let n = index;
  let label = '';
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export function parseGapList(raw, maxBound) {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .map((n) => parseInt(n, 10))
          .filter((n) => Number.isFinite(n) && n > 0 && n < maxBound)
      )
    ).sort((a, b) => a - b);
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw < maxBound) {
    return [Math.floor(raw)];
  }
  if (typeof raw !== 'string') return [];
  return Array.from(
    new Set(
      raw
        .split(/[,;\s]+/)
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0 && n < maxBound)
    )
  ).sort((a, b) => a - b);
}

export function computeSeatNumbers(count, mode = NUMBERING_MODES.LTR) {
  if (mode === NUMBERING_MODES.RTL) {
    return Array.from({ length: count }, (_, i) => count - i);
  }
  if (mode === NUMBERING_MODES.CENTER_ODD_LEFT_EVEN_RIGHT) {
    const leftCount = Math.ceil(count / 2);
    const rightCount = count - leftCount;
    const left = [];
    for (let i = leftCount - 1; i >= 0; i -= 1) {
      left.push(i * 2 + 1); // ... 5, 3, 1
    }
    const right = [];
    for (let i = 0; i < rightCount; i += 1) {
      right.push((i + 1) * 2); // 2, 4, 6 ...
    }
    return [...left, ...right];
  }
  return Array.from({ length: count }, (_, i) => i + 1);
}

export function generateSeatMap({
  layoutType = LAYOUT_TYPES.AUDITORIUM,
  stageShape = null,
  rowsCount = 10,
  seatsPerRow = 15,
  aisleAfterCol = 0,
  verticalAisles = '',
  horizontalWalkways = '',
  numberingMode = NUMBERING_MODES.LTR,
  curveIntensity = 1,
  tableCount = 10,
  seatsPerTable = 8,
  stageLabel = 'SÂN KHẤU',
  blueprintUrl = '',
  levelId = 'F1',
  levelName = 'Tầng 1',
  existingLevels = null,
  existingFixtures = null,
  existingSeatsOtherLevels = [],
  existingTablesOtherLevels = [],
} = {}) {
  const safeType = Object.values(LAYOUT_TYPES).includes(layoutType)
    ? layoutType
    : LAYOUT_TYPES.AUDITORIUM;
  const resolvedStageShape =
    stageShape && Object.values(STAGE_SHAPES).includes(stageShape)
      ? stageShape
      : safeType === LAYOUT_TYPES.THEATER
      ? STAGE_SHAPES.CURVED
      : STAGE_SHAPES.RECT;

  const levels =
    Array.isArray(existingLevels) && existingLevels.length > 0
      ? existingLevels
      : [{ id: levelId, name: levelName }];

  const seats = [...existingSeatsOtherLevels];
  const tables = [...existingTablesOtherLevels];
  let width = 1040;
  let height = 700;
  const keyPrefix = levelId && levelId !== 'F1' ? `${levelId}-` : '';
  const labelPrefix = levelId && levelId !== 'F1' ? `${levelName} · ` : '';

  const vAisles = parseGapList(
    verticalAisles !== '' && verticalAisles != null ? verticalAisles : aisleAfterCol,
    Math.max(2, Number(seatsPerRow) || 15)
  );
  const hWalkways = parseGapList(
    horizontalWalkways,
    Math.max(2, Number(rowsCount) || 10)
  );

  if (safeType === LAYOUT_TYPES.GALA) {
    const tCount = Math.max(1, Math.min(60, Number(tableCount) || 10));
    const perTable = Math.max(2, Math.min(16, Number(seatsPerTable) || 8));
    const cols = Math.min(5, Math.max(2, Math.ceil(Math.sqrt(tCount * 1.4))));
    const rows = Math.ceil(tCount / cols);
    const cellW = 195;
    const cellH = 195;
    const topOffset = resolvedStageShape === STAGE_SHAPES.T_SHAPE ? 255 : 210;
    width = Math.max(1000, cols * cellW + 160);
    height = Math.max(680, rows * cellH + topOffset + 80);
    const startX = (width - (cols - 1) * cellW) / 2;
    const tableRadius = 42;
    const seatOrbit = 65;

    for (let t = 0; t < tCount; t += 1) {
      const col = t % cols;
      const row = Math.floor(t / cols);
      const cx = Math.round(startX + col * cellW);
      const cy = Math.round(topOffset + row * cellH);
      const tableCode = `T${String(t + 1).padStart(2, '0')}`;
      const tableName = `Bàn ${t + 1}`;
      tables.push({ id: `${keyPrefix}${tableCode}`, code: tableCode, label: tableName, levelId, x: cx, y: cy, radius: tableRadius });

      for (let s = 0; s < perTable; s += 1) {
        const angle = (2 * Math.PI * s) / perTable - Math.PI / 2;
        const sx = Math.round(cx + seatOrbit * Math.cos(angle));
        const sy = Math.round(cy + seatOrbit * Math.sin(angle));
        const seatNum = String(s + 1).padStart(2, '0');
        seats.push({
          seatKey: `${keyPrefix}${tableCode}-${seatNum}`,
          label: `${labelPrefix}${tableName} - Ghế ${seatNum}`,
          row: tableCode,
          number: s + 1,
          table: tableCode,
          levelId,
          x: sx,
          y: sy,
          status: SEAT_STATUSES.AVAILABLE,
          trait: SEAT_TRAITS.STANDARD,
          ticketTypeId: null,
        });
      }
    }
  } else {
    const rCount = Math.max(1, Math.min(40, Number(rowsCount) || 10));
    const sCount = Math.max(1, Math.min(40, Number(seatsPerRow) || 15));
    const seatGapX = 34;
    const seatGapY = 38;
    const aisleWidth = 42;
    const walkwayHeight = 36;
    const totalRowWidth = (sCount - 1) * seatGapX + vAisles.length * aisleWidth;
    const totalRowsHeight = (rCount - 1) * seatGapY + hWalkways.length * walkwayHeight;
    const topOffset = resolvedStageShape === STAGE_SHAPES.T_SHAPE ? 225 : 165;
    width = Math.max(1000, totalRowWidth + 200);
    height = Math.max(660, totalRowsHeight + topOffset + 110);
    const startX = (width - totalRowWidth) / 2;
    const centerX = width / 2;
    const numbers = computeSeatNumbers(sCount, numberingMode);
    const curveFactor = Math.max(0, Math.min(2, Number(curveIntensity) || 1));

    for (let r = 0; r < rCount; r += 1) {
      const rowLabel = rowIndexToLabel(r);
      const passedWalkways = hWalkways.filter((w) => r >= w).length;
      const baseY = topOffset + r * seatGapY + passedWalkways * walkwayHeight;

      for (let c = 0; c < sCount; c += 1) {
        const passedAisles = vAisles.filter((a) => c >= a).length;
        const x = Math.round(startX + c * seatGapX + passedAisles * aisleWidth);
        let y = Math.round(baseY);
        if (safeType === LAYOUT_TYPES.THEATER && totalRowWidth > 0) {
          const norm = (x - centerX) / (totalRowWidth / 2);
          const curveDepth = (26 + r * 2.1) * curveFactor;
          // U-shaped arc hugging the curved stage: center seats sit lower, side wings curve upward
          y = Math.round(baseY + (1 - norm * norm) * curveDepth);
        }
        const seatNumber = numbers[c];
        const seatNumStr = String(seatNumber).padStart(2, '0');
        seats.push({
          seatKey: `${keyPrefix}${rowLabel}-${seatNumStr}`,
          label: `${labelPrefix}Hàng ${rowLabel} - Ghế ${seatNumStr}`,
          row: rowLabel,
          number: seatNumber,
          table: null,
          levelId,
          x,
          y,
          status: SEAT_STATUSES.AVAILABLE,
          trait: SEAT_TRAITS.STANDARD,
          ticketTypeId: null,
        });
      }
    }
  }

  const fixtures = Array.isArray(existingFixtures)
    ? existingFixtures
    : [
        { id: 'exit-left', type: FIXTURE_TYPES.EXIT, label: 'LỐI RA', levelId, x: 52, y: height - 56, width: 78, height: 28 },
        { id: 'exit-right', type: FIXTURE_TYPES.EXIT, label: 'LỐI RA', levelId, x: width - 130, y: height - 56, width: 78, height: 28 },
      ];

  return {
    version: 2,
    layoutType: safeType,
    stageShape: resolvedStageShape,
    stageLabel: (stageLabel || 'SÂN KHẤU').trim() || 'SÂN KHẤU',
    blueprintUrl: blueprintUrl || '',
    width,
    height,
    levels,
    fixtures,
    tables,
    seats,
    meta: {
      rowsCount: Number(rowsCount) || 10,
      seatsPerRow: Number(seatsPerRow) || 15,
      aisleAfterCol: vAisles[0] || 0,
      verticalAisles: vAisles.join(', '),
      horizontalWalkways: hWalkways.join(', '),
      numberingMode,
      curveIntensity: Number(curveIntensity) || 1,
      tableCount: Number(tableCount) || 10,
      seatsPerTable: Number(seatsPerTable) || 8,
    },
  };
}

export function cloneSeatMap(seatMap) {
  if (!seatMap || typeof seatMap !== 'object') return null;
  return JSON.parse(JSON.stringify(seatMap));
}

export function computeSeatStats(seatMap) {
  const seats = Array.isArray(seatMap?.seats) ? seatMap.seats : [];
  let available = 0;
  let broken = 0;
  let blocked = 0;
  let wheelchair = 0;
  let restrictedView = 0;
  const byTier = {};

  for (const seat of seats) {
    if (seat.status === SEAT_STATUSES.BROKEN) {
      broken += 1;
    } else if (seat.status === SEAT_STATUSES.BLOCKED) {
      blocked += 1;
    } else {
      available += 1;
      if (seat.trait === SEAT_TRAITS.WHEELCHAIR) wheelchair += 1;
      if (seat.trait === SEAT_TRAITS.RESTRICTED_VIEW) restrictedView += 1;
      if (seat.ticketTypeId) {
        const key = String(seat.ticketTypeId);
        byTier[key] = (byTier[key] || 0) + 1;
      }
    }
  }

  return {
    total: seats.length,
    available,
    broken,
    blocked,
    wheelchair,
    restrictedView,
    byTier,
  };
}

export function getRowLabels(seatMap) {
  const seats = Array.isArray(seatMap?.seats) ? seatMap.seats : [];
  const seen = new Set();
  const list = [];
  for (const s of seats) {
    if (s.row && !seen.has(s.row)) {
      seen.add(s.row);
      list.push(s.row);
    }
  }
  return list;
}

export function assignRowsToTier(seatMap, { startRow, endRow, ticketTypeId, replace = true }) {
  const next = cloneSeatMap(seatMap);
  if (!next || !Array.isArray(next.seats)) return next;
  const rows = getRowLabels(next);
  const startIdx = rows.indexOf(startRow);
  const endIdx = rows.indexOf(endRow);
  if (startIdx < 0 || endIdx < 0) return next;
  const lo = Math.min(startIdx, endIdx);
  const hi = Math.max(startIdx, endIdx);
  const targetRows = new Set(rows.slice(lo, hi + 1));

  next.seats = next.seats.map((seat) => {
    if (seat.status !== SEAT_STATUSES.AVAILABLE) return seat;
    if (targetRows.has(seat.row)) {
      return { ...seat, ticketTypeId: ticketTypeId || null };
    }
    if (replace && ticketTypeId && String(seat.ticketTypeId || '') === String(ticketTypeId)) {
      return { ...seat, ticketTypeId: null };
    }
    return seat;
  });
  return next;
}

export function autoDistributeTiers(seatMap, ticketTypes = []) {
  const next = cloneSeatMap(seatMap);
  if (!next || !Array.isArray(next.seats) || !Array.isArray(ticketTypes) || ticketTypes.length === 0) {
    return next;
  }

  const sellableIndices = [];
  next.seats.forEach((seat, idx) => {
    if (seat.status === SEAT_STATUSES.AVAILABLE) {
      sellableIndices.push(idx);
    }
  });
  if (sellableIndices.length === 0) return next;

  const tiers = ticketTypes.map((t) => ({
    key: String(t.clientTicketTypeKey || t.id),
    wanted: Math.max(0, Number(t.totalQuantity) || 0),
  }));

  const totalWanted = tiers.reduce((sum, t) => sum + t.wanted, 0);
  const allocations = [];
  let assigned = 0;

  if (totalWanted > 0) {
    tiers.forEach((t, idx) => {
      const share =
        idx === tiers.length - 1
          ? Math.max(0, sellableIndices.length - assigned)
          : Math.round((t.wanted / totalWanted) * sellableIndices.length);
      const count = Math.min(share, sellableIndices.length - assigned);
      allocations.push({ key: t.key, count });
      assigned += count;
    });
  } else {
    const base = Math.floor(sellableIndices.length / tiers.length);
    let rem = sellableIndices.length % tiers.length;
    tiers.forEach((t) => {
      const count = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      allocations.push({ key: t.key, count });
    });
  }

  let cursor = 0;
  allocations.forEach(({ key, count }) => {
    for (let i = 0; i < count && cursor < sellableIndices.length; i += 1) {
      const seatIdx = sellableIndices[cursor];
      next.seats[seatIdx].ticketTypeId = key;
      cursor += 1;
    }
  });
  return next;
}

export function remapSeatMapTicketTypeIds(seatMap, keyToUuidMap = {}) {
  const next = cloneSeatMap(seatMap);
  if (!next || !Array.isArray(next.seats)) return next;
  next.seats = next.seats.map((seat) => {
    if (!seat.ticketTypeId) return seat;
    const mapped = keyToUuidMap[String(seat.ticketTypeId)];
    return mapped ? { ...seat, ticketTypeId: mapped } : seat;
  });
  return next;
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchVenuesByLocation(venues = [], { venue = '', city = '', address = '' } = {}) {
  if (!Array.isArray(venues) || venues.length === 0) return [];
  const qName = normalizeText(venue);
  const qCity = normalizeText(city);
  const qAddr = normalizeText(address);

  if (!qName && !qCity && !qAddr) return venues;

  const scored = venues
    .map((v) => {
      const vName = normalizeText(v.name);
      const vCity = normalizeText(v.city);
      const vAddr = normalizeText(v.address);
      let score = 0;
      if (qName) {
        if (vName === qName) score += 100;
        else if (vName.includes(qName) || qName.includes(vName)) score += 60;
      }
      if (qCity) {
        if (vCity === qCity) score += 30;
        else if (vCity.includes(qCity) || qCity.includes(vCity)) score += 15;
      }
      if (qAddr) {
        if (vAddr === qAddr) score += 40;
        else if (vAddr.includes(qAddr) || qAddr.includes(vAddr)) score += 20;
      }
      return { venue: v, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map((entry) => entry.venue);
}

export function isSeatedEvent(event) {
  if (!event) return false;
  const isOnline =
    event.isOnline === true ||
    String(event.eventFormat || '').toUpperCase() === 'ONLINE';
  if (isOnline) return false;
  return Array.isArray(event.seatMap?.seats) && event.seatMap.seats.length > 0;
}
