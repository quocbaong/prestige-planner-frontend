import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion as Motion } from 'framer-motion';
import {
  X,
  Ticket,
  Calendar,
  Clock,
  MapPin,
  Music,
  Star,
  Users,
  Armchair,
  Plus,
  Minus,
  Info,
  ShoppingCart
} from 'lucide-react';
import { eventService } from '@/services/events/eventService';

const CATEGORY_LABELS = {
  MUSIC: 'Âm nhạc',
  TECH: 'Công nghệ',
  FOOD: 'Ẩm thực',
  ART: 'Nghệ thuật',
  BUSINESS: 'Doanh nghiệp',
  SPORTS: 'Thể thao',
  EDUCATION: 'Giáo dục',
  ENTERTAINMENT: 'Giải trí',
  OTHER: 'Sự kiện'
};

// Color for currently selected seats (Vibrant Orange, highly contrasting with purple/blue tiers and gray sold seats)
const SELECTED_SEAT_COLOR = '#f97316';

// Tier color definitions matching the reference design (Purple VIP, Blue Premium, Green Standard, + extras)
const TIER_COLORS = [
  { dotHex: '#9b72f2', hoverHex: '#7c3aed' },
  { dotHex: '#69b4f8', hoverHex: '#3b82f6' },
  { dotHex: '#63d89b', hoverHex: '#10b981' },
  { dotHex: '#fbbf24', hoverHex: '#d97706' },
  { dotHex: '#f472b6', hoverHex: '#db2777' }
];

const formatCurrencyVnd = (amount, { allowFree = false } = {}) => {
  const num = Number(amount);
  if (isNaN(num) || num <= 0) return allowFree && num === 0 ? 'Miễn phí' : '0đ';
  return `${new Intl.NumberFormat('vi-VN').format(num)}đ`;
};

const formatEventDateTime = (dateStr) => {
  if (!dateStr) return null;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return null;
    const weekday = d.toLocaleDateString('vi-VN', { weekday: 'long' });
    const capitalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
    const datePart = d.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
    const timePart = d.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    return {
      dateStr: `${capitalizedWeekday}, ${datePart}`,
      timeStr: timePart
    };
  } catch {
    return null;
  }
};

const formatShortDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    return new Date(dateStr).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  } catch {
    return '';
  }
};

const getTierAvailability = (ticket, event, now = Date.now()) => {
  const total = Math.max(0, Number(ticket?.totalQuantity) || 0);
  const sold = Math.min(total, Math.max(0, Number(ticket?.soldQuantity) || 0));
  const remaining = Math.max(0, total - sold);
  const maxPerOrderCap = Math.max(0, Number(ticket?.maxPerOrder ?? 8));
  const orderLimit = Math.min(remaining, maxPerOrderCap);

  let statusReason = '';
  if (!event || event.isSalesActive === false) {
    statusReason = 'Tạm ngưng bán vé';
  } else if (event.registrationDeadline && now >= Date.parse(event.registrationDeadline)) {
    statusReason = 'Đã hết hạn đăng ký';
  } else if (event.startDate && now >= Date.parse(event.startDate)) {
    statusReason = 'Sự kiện đã bắt đầu';
  } else if (ticket?.isActive === false) {
    statusReason = 'Ngừng bán';
  } else if (ticket?.saleStartDate && now < Date.parse(ticket.saleStartDate)) {
    statusReason = `Mở bán từ ${formatShortDate(ticket.saleStartDate)}`;
  } else if (ticket?.saleEndDate && now >= Date.parse(ticket.saleEndDate)) {
    statusReason = 'Hết thời gian bán';
  } else if (remaining <= 0 || maxPerOrderCap === 0) {
    statusReason = 'Hết vé';
  }

  return {
    total,
    sold,
    remaining,
    maxPerOrderCap,
    orderLimit,
    isBookable: !statusReason && orderLimit > 0,
    statusReason
  };
};

const computeSortedTiers = (eventData) => {
  const raw = Array.isArray(eventData?.ticketTypes) ? eventData.ticketTypes : [];
  if (raw.length === 0) return [];

  const sorted = [...raw].sort((a, b) => {
    const diff = (Number(b.price) || 0) - (Number(a.price) || 0);
    if (diff !== 0) return diff;
    return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
  });

  return sorted.map((tier, idx) => {
    const colorMeta = TIER_COLORS[idx % TIER_COLORS.length];
    const availability = getTierAvailability(tier, eventData);
    return {
      tier,
      colorMeta,
      availability
    };
  });
};

/**
 * Generates a fan-shaped radial amphitheater layout where the seat count
 * matches the organizer's configured `totalQuantity` per `ticketType` (and
 * exact `soldQuantity` sold seats), dynamically sizing rows, radii, and
 * SVG viewBox so the seating chart fills the container cleanly at any capacity.
 */
const MAX_VISUAL_SEATS_CAP = 600;

const allocateByWeights = (total, weights) => {
  if (total <= 0 || weights.length === 0) return weights.map(() => 0);
  const weightSum = weights.reduce((acc, w) => acc + w, 0) || 1;
  const counts = weights.map((w) => Math.floor((total * w) / weightSum));
  let remainder = total - counts.reduce((acc, c) => acc + c, 0);

  // Distribute remainder from outer/center priority
  let idx = counts.length - 1;
  while (remainder > 0) {
    counts[idx % counts.length] += 1;
    remainder -= 1;
    idx = idx > 0 ? idx - 1 : counts.length - 1;
  }
  return counts;
};

const distributeAcrossWedgesSymmetrically = (rowTotal, numWedges) => {
  const base = Math.floor(rowTotal / numWedges);
  const rem = rowTotal % numWedges;
  const result = new Array(numWedges).fill(base);

  if (numWedges === 3) {
    if (rem === 1) result[1] += 1;
    else if (rem === 2) {
      result[0] += 1;
      result[2] += 1;
    }
    return result;
  }

  // numWedges === 5
  if (rem === 1) {
    result[2] += 1;
  } else if (rem === 2) {
    result[1] += 1;
    result[3] += 1;
  } else if (rem === 3) {
    result[1] += 1;
    result[2] += 1;
    result[3] += 1;
  } else if (rem === 4) {
    result[0] += 1;
    result[1] += 1;
    result[3] += 1;
    result[4] += 1;
  }
  return result;
};

const buildAmphitheaterLayout = (sortedTiers) => {
  if (!sortedTiers || sortedTiers.length === 0) {
    return {
      seats: [],
      viewBox: '0 0 640 320',
      seatRadius: 5,
      stagePath: 'M 384 20 L 476 20 L 484 40 Q 430 51 376 40 Z',
      stageIconTransform: 'translate(394, 21) scale(0.52)',
      stageTextX: 441,
      stageTextY: 33.5,
      stageFontSize: 9.5,
      totalActualSeats: 0
    };
  }

  const totalActualSeats = sortedTiers.reduce(
    (sum, t) => sum + Math.max(0, t.availability.total),
    0
  );

  // 1:1 exact seat count up to MAX_VISUAL_SEATS_CAP
  const scaleFactor =
    totalActualSeats > MAX_VISUAL_SEATS_CAP
      ? MAX_VISUAL_SEATS_CAP / totalActualSeats
      : 1;

  const tierVisualTargets = sortedTiers.map((t) => {
    const rawTotal = Math.max(0, t.availability.total);
    if (rawTotal === 0) return 0;
    if (scaleFactor === 1) return rawTotal;
    return Math.max(5, Math.round(rawTotal * scaleFactor));
  });

  const totalVisualSeats = tierVisualTargets.reduce((a, b) => a + b, 0);

  // Focal center high above the stage so the inner 3 wedges sit beneath the stage
  // and the outer 2 wing wedges sit cleanly to the left and right of the stage.
  const centerX = 430;
  const centerY = -130;
  const baseRadius = 215;

  const isCompactEvent = totalVisualSeats <= 150;
  // Keep original UI structure, slightly widening wedge and reducing dot radius so seats don't touch
  const wedgeSpan = isCompactEvent ? 12.0 : 13.2;
  const aisleAngle = isCompactEvent ? 4.2 : 3.6;
  const rowStep = isCompactEvent ? 14.5 : 13.5;
  const bandGap = isCompactEvent ? 21 : 18.5;
  const seatRadius = isCompactEvent ? 4.2 : 4.5;

  // 5 radial wedges (or 3 for tiny events < 35 seats)
  const wedgeDefs =
    totalVisualSeats < 35
      ? [
        {
          wedgeIdx: 0,
          code: '1',
          startAngle: -(wedgeSpan * 1.5 + aisleAngle),
          endAngle: -(wedgeSpan * 0.5 + aisleAngle)
        },
        {
          wedgeIdx: 1,
          code: '2',
          startAngle: -wedgeSpan * 0.5,
          endAngle: wedgeSpan * 0.5
        },
        {
          wedgeIdx: 2,
          code: '3',
          startAngle: wedgeSpan * 0.5 + aisleAngle,
          endAngle: wedgeSpan * 1.5 + aisleAngle
        }
      ]
      : [
        {
          wedgeIdx: 0,
          code: '1',
          startAngle: -(wedgeSpan * 2.5 + aisleAngle * 2),
          endAngle: -(wedgeSpan * 1.5 + aisleAngle * 2)
        },
        {
          wedgeIdx: 1,
          code: '2',
          startAngle: -(wedgeSpan * 1.5 + aisleAngle),
          endAngle: -(wedgeSpan * 0.5 + aisleAngle)
        },
        {
          wedgeIdx: 2,
          code: '3',
          startAngle: -wedgeSpan * 0.5,
          endAngle: wedgeSpan * 0.5
        },
        {
          wedgeIdx: 3,
          code: '4',
          startAngle: wedgeSpan * 0.5 + aisleAngle,
          endAngle: wedgeSpan * 1.5 + aisleAngle
        },
        {
          wedgeIdx: 4,
          code: '5',
          startAngle: wedgeSpan * 1.5 + aisleAngle * 2,
          endAngle: wedgeSpan * 2.5 + aisleAngle * 2
        }
      ];

  const numWedges = wedgeDefs.length;

  // Target seats per full arc row so each wedge ALWAYS has at least 4–8 dense seats per row
  const idealSeatsPerFullRow =
    totalVisualSeats < 35
      ? 14
      : totalVisualSeats <= 140
        ? 25
        : totalVisualSeats <= 280
          ? 33
          : 42;

  // Determine total rows across each tier and group into concentric rings (2–4 rows per ring)
  const blockRings = [];
  let ringLetterIdx = 0;
  let radiusTracker = baseRadius;

  sortedTiers.forEach((tierMeta, tierIdx) => {
    const targetSeats = tierVisualTargets[tierIdx];
    if (targetSeats <= 0) return;

    const totalTierRows = Math.max(
      1,
      Math.min(12, Math.round(targetSeats / idealSeatsPerFullRow))
    );

    // Weight each row by its actual radius so outer rows get proportionally more seats
    const tierRadii = [];
    let tempR = radiusTracker;
    const splitAfterRow =
      (sortedTiers.length === 1 && totalTierRows >= 4) || totalTierRows >= 5
        ? Math.floor(totalTierRows / 2)
        : totalTierRows;

    for (let r = 0; r < totalTierRows; r++) {
      if (r === splitAfterRow) tempR += bandGap - rowStep;
      tierRadii.push(tempR);
      tempR += rowStep;
    }

    const allTierRowTotals = allocateByWeights(targetSeats, tierRadii).filter((c) => c > 0);

    if (splitAfterRow < allTierRowTotals.length) {
      blockRings.push({
        tierMeta,
        prefix: String.fromCharCode(65 + (ringLetterIdx % 26)),
        rowTotals: allTierRowTotals.slice(0, splitAfterRow)
      });
      ringLetterIdx += 1;
      blockRings.push({
        tierMeta,
        prefix: String.fromCharCode(65 + (ringLetterIdx % 26)),
        rowTotals: allTierRowTotals.slice(splitAfterRow)
      });
      ringLetterIdx += 1;
    } else {
      blockRings.push({
        tierMeta,
        prefix: String.fromCharCode(65 + (ringLetterIdx % 26)),
        rowTotals: allTierRowTotals
      });
      ringLetterIdx += 1;
    }

    radiusTracker = tempR + bandGap - rowStep;
  });

  let currentRadius = baseRadius;

  const rawSeatsByTier = new Map();
  sortedTiers.forEach((t) => rawSeatsByTier.set(String(t.tier.id), []));

  const allSeats = [];
  const sectorSeatCounters = new Map();

  blockRings.forEach((ring) => {
    const { tierMeta, prefix, rowTotals } = ring;
    if (!rowTotals || rowTotals.length === 0) return;

    rowTotals.forEach((rowTotal) => {
      const radius = currentRadius;
      const wedgeCounts = distributeAcrossWedgesSymmetrically(rowTotal, numWedges);

      wedgeDefs.forEach((wedge, wIdx) => {
        const countInWedge = wedgeCounts[wIdx];
        if (countInWedge <= 0) return;

        const sectorCode = `${prefix}${wedge.code}`;
        const prevSectorCount = sectorSeatCounters.get(sectorCode) || 0;
        const spanDeg = wedge.endAngle - wedge.startAngle;

        for (let s = 0; s < countInWedge; s++) {
          let t = 0.5;
          if (countInWedge === 2) {
            t = s === 0 ? 0.25 : 0.75;
          } else if (countInWedge > 2) {
            t = s / (countInWedge - 1);
          }

          const angleDeg = wedge.startAngle + t * spanDeg;
          const angleRad = (angleDeg * Math.PI) / 180;

          const x = centerX + radius * Math.sin(angleRad);
          const y = centerY + radius * Math.cos(angleRad);

          const seatNumber = prevSectorCount + s + 1;
          const seatId = `${sectorCode}-${seatNumber}`;

          const seatObj = {
            id: seatId,
            sectorCode,
            x: Number(x.toFixed(1)),
            y: Number(y.toFixed(1)),
            tier: tierMeta.tier,
            colorMeta: tierMeta.colorMeta,
            availability: tierMeta.availability,
            isBooked: false,
            isBookable: tierMeta.availability.isBookable
          };

          allSeats.push(seatObj);
          const bucket = rawSeatsByTier.get(String(tierMeta.tier.id));
          if (bucket) bucket.push(seatObj);
        }

        sectorSeatCounters.set(sectorCode, prevSectorCount + countInWedge);
      });

      currentRadius += rowStep;
    });

    currentRadius += bandGap;
  });

  // Mark exact `soldQuantity` seats (or proportional when capped) as `isBooked = true`
  sortedTiers.forEach((tierMeta) => {
    const bucket = rawSeatsByTier.get(String(tierMeta.tier.id)) || [];
    if (bucket.length === 0) return;

    const { total, sold } = tierMeta.availability;
    let visualSoldCount = 0;
    if (total <= 0 || sold >= total) {
      visualSoldCount = bucket.length;
    } else if (sold > 0) {
      if (bucket.length === total) {
        visualSoldCount = sold;
      } else {
        visualSoldCount = Math.min(
          bucket.length,
          Math.max(1, Math.round((sold / total) * bucket.length))
        );
      }
    }

    const ranked = [...bucket].sort((a, b) => {
      let ha = 0;
      let hb = 0;
      for (let i = 0; i < a.id.length; i++) ha = (ha * 31 + a.id.charCodeAt(i)) % 997;
      for (let i = 0; i < b.id.length; i++) hb = (hb * 31 + b.id.charCodeAt(i)) % 997;
      return ha - hb;
    });

    for (let i = 0; i < visualSoldCount; i++) {
      ranked[i].isBooked = true;
      ranked[i].isBookable = false;
    }
  });

  // Stage spans cleanly above the inner wedges with a compact, elegant curved trapezoid
  const stageHalfTop = isCompactEvent ? 46 : 52;
  const stageHalfBottom = isCompactEvent ? 54 : 62;
  const stageTopY = 20;
  const stageSideBottomY = 40;
  const stageCurveCtrlY = 51;

  const stagePath = `M ${centerX - stageHalfTop} ${stageTopY} L ${centerX + stageHalfTop
    } ${stageTopY} L ${centerX + stageHalfBottom} ${stageSideBottomY} Q ${centerX} ${stageCurveCtrlY} ${centerX - stageHalfBottom
    } ${stageSideBottomY} Z`;

  const stageIconTransform = `translate(${centerX - 36}, 21) scale(0.52)`;
  const stageTextX = centerX + 11;
  const stageTextY = 33.5;
  const stageFontSize = 9.5;

  // Compute tight viewBox framing the stage + all generated seats
  let minX = centerX - stageHalfBottom;
  let maxX = centerX + stageHalfBottom;
  let minY = stageTopY;
  let maxY = stageCurveCtrlY + 40;

  allSeats.forEach((s) => {
    if (s.x - seatRadius < minX) minX = s.x - seatRadius;
    if (s.x + seatRadius > maxX) maxX = s.x + seatRadius;
    if (s.y - seatRadius < minY) minY = s.y - seatRadius;
    if (s.y + seatRadius > maxY) maxY = s.y + seatRadius;
  });

  const padX = 16;
  const padTop = 4;
  const padBottom = 12;
  const vbX = Math.floor(minX - padX);
  const vbY = Math.floor(minY - padTop);
  const vbW = Math.ceil(maxX - minX + padX * 2);
  const vbH = Math.ceil(maxY - minY + padTop + padBottom);

  return {
    seats: allSeats,
    viewBox: `${vbX} ${vbY} ${vbW} ${vbH}`,
    seatRadius,
    stagePath,
    stageIconTransform,
    stageTextX,
    stageTextY,
    stageFontSize,
    totalActualSeats
  };
};

const SeatSelectionDialog = ({
  onClose,
  initialEvent,
  selectedTicketTypeId,
  currentSelectedSeats,
  onConfirmSeats,
  onEventRefreshed
}) => {
  const [fetchedEvent, setFetchedEvent] = useState(null);
  const liveEvent = fetchedEvent || initialEvent;

  const sortedTiers = useMemo(() => computeSortedTiers(liveEvent), [liveEvent]);
  const amphitheaterLayout = useMemo(
    () => buildAmphitheaterLayout(sortedTiers),
    [sortedTiers]
  );
  const amphitheaterSeats = amphitheaterLayout.seats;

  const [selectedSeats, setSelectedSeats] = useState(() => {
    if (currentSelectedSeats && currentSelectedSeats.length > 0) {
      return currentSelectedSeats;
    }
    return [];
  });

  const [activeTierId, setActiveTierId] = useState(() => {
    if (currentSelectedSeats?.[0]?.tier?.id) {
      return currentSelectedSeats[0].tier.id;
    }
    return selectedTicketTypeId || sortedTiers[0]?.tier?.id || '';
  });

  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const viewportRef = useRef(null);
  const dragOriginRef = useRef({ startX: 0, startY: 0, panX: 0, panY: 0 });
  const isInteractingRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const cleanupDragRef = useRef(null);
  const [hoveredSeat, setHoveredSeat] = useState(null);
  const [warningMessage, setWarningMessage] = useState('');

  // Effective pan is reset to center when zoomed out to 1 or below
  const effectivePan = zoomLevel <= 1 ? { x: 0, y: 0 } : panOffset;

  // Cleanup drag listeners on unmount
  useEffect(() => {
    return () => {
      if (cleanupDragRef.current) {
        cleanupDragRef.current();
        cleanupDragRef.current = null;
      }
    };
  }, []);

  // Non-passive wheel zoom listener on the viewport element
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;

    const onWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      setZoomLevel((z) => {
        const next = Math.min(2.0, Math.max(0.75, +(z + delta).toFixed(2)));
        if (next <= 1) setPanOffset({ x: 0, y: 0 });
        return next;
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Google Maps-style drag-to-pan handlers: ONLY active when zoomed in (zoomLevel > 1)
  const handleViewportMouseDown = (e) => {
    if (e.button !== 0 || zoomLevel <= 1) return;

    if (cleanupDragRef.current) {
      cleanupDragRef.current();
      cleanupDragRef.current = null;
    }

    isInteractingRef.current = true;
    hasDraggedRef.current = false;
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      panX: panOffset.x,
      panY: panOffset.y
    };

    const handleWindowMouseMove = (moveEvent) => {
      if (!isInteractingRef.current) return;
      const dx = moveEvent.clientX - dragOriginRef.current.startX;
      const dy = moveEvent.clientY - dragOriginRef.current.startY;

      // Threshold: 6px distance to distinguish between a click and an intentional drag
      if (!hasDraggedRef.current) {
        if (Math.hypot(dx, dy) < 6) return;
        hasDraggedRef.current = true;
        setIsDragging(true);
      }

      const maxPanX = Math.round(360 * (zoomLevel - 1));
      const maxPanY = Math.round(260 * (zoomLevel - 1));
      const nextX = Math.max(-maxPanX, Math.min(maxPanX, dragOriginRef.current.panX + dx));
      const nextY = Math.max(-maxPanY, Math.min(maxPanY, dragOriginRef.current.panY + dy));
      setPanOffset({ x: nextX, y: nextY });
    };

    const handleWindowMouseUp = () => {
      if (cleanupDragRef.current) {
        cleanupDragRef.current();
        cleanupDragRef.current = null;
      }
      isInteractingRef.current = false;
      setIsDragging(false);

      if (hasDraggedRef.current) {
        // Keep hasDraggedRef true briefly (80ms) so any pending click event from release is suppressed
        setTimeout(() => {
          hasDraggedRef.current = false;
        }, 80);
      }
    };

    cleanupDragRef.current = () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
  };

  const handleViewportTouchStart = (e) => {
    if (zoomLevel <= 1 || e.touches.length !== 1) return;

    if (cleanupDragRef.current) {
      cleanupDragRef.current();
      cleanupDragRef.current = null;
    }

    const touch = e.touches[0];
    isInteractingRef.current = true;
    hasDraggedRef.current = false;
    dragOriginRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      panX: panOffset.x,
      panY: panOffset.y
    };

    const handleWindowTouchMove = (moveEvent) => {
      if (!isInteractingRef.current || moveEvent.touches.length !== 1) return;
      const t = moveEvent.touches[0];
      const dx = t.clientX - dragOriginRef.current.startX;
      const dy = t.clientY - dragOriginRef.current.startY;

      if (!hasDraggedRef.current) {
        if (Math.hypot(dx, dy) < 8) return;
        hasDraggedRef.current = true;
        setIsDragging(true);
      }

      const maxPanX = Math.round(360 * (zoomLevel - 1));
      const maxPanY = Math.round(260 * (zoomLevel - 1));
      const nextX = Math.max(-maxPanX, Math.min(maxPanX, dragOriginRef.current.panX + dx));
      const nextY = Math.max(-maxPanY, Math.min(maxPanY, dragOriginRef.current.panY + dy));
      setPanOffset({ x: nextX, y: nextY });
    };

    const handleWindowTouchEnd = () => {
      if (cleanupDragRef.current) {
        cleanupDragRef.current();
        cleanupDragRef.current = null;
      }
      isInteractingRef.current = false;
      setIsDragging(false);

      if (hasDraggedRef.current) {
        setTimeout(() => {
          hasDraggedRef.current = false;
        }, 80);
      }
    };

    cleanupDragRef.current = () => {
      window.removeEventListener('touchmove', handleWindowTouchMove);
      window.removeEventListener('touchend', handleWindowTouchEnd);
    };

    window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
    window.addEventListener('touchend', handleWindowTouchEnd);
  };

  // Fetch latest event & ticket inventory from the API on mount
  useEffect(() => {
    if (!initialEvent?.id) return undefined;
    let cancelled = false;
    eventService
      .getPublicEventDetail(initialEvent.id)
      .then((res) => {
        if (!cancelled && res?.data) {
          setFetchedEvent(res.data);
          if (typeof onEventRefreshed === 'function') {
            onEventRefreshed(res.data);
          }
        }
      })
      .catch((err) => {
        console.error('Failed to refresh event detail from API:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [initialEvent?.id, onEventRefreshed]);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeTierMeta = useMemo(() => {
    if (selectedSeats.length > 0 && selectedSeats[0]?.tier?.id) {
      const found = sortedTiers.find(
        (t) => String(t.tier.id) === String(selectedSeats[0].tier.id)
      );
      if (found) return found;
    }
    return (
      sortedTiers.find((t) => String(t.tier.id) === String(activeTierId)) ||
      sortedTiers[0] ||
      null
    );
  }, [sortedTiers, selectedSeats, activeTierId]);

  const effectiveMaxLimit = useMemo(() => {
    if (!activeTierMeta) return 8;
    return activeTierMeta.availability.orderLimit || activeTierMeta.availability.maxPerOrderCap || 8;
  }, [activeTierMeta]);

  const handleSelectTierCard = (tierMeta) => {
    setWarningMessage('');
    setActiveTierId(tierMeta.tier.id);

    if (!tierMeta.availability.isBookable) {
      setWarningMessage(
        `Hạng vé "${tierMeta.tier.name}" hiện không khả dụng (${tierMeta.availability.statusReason}).`
      );
      return;
    }

    if (
      selectedSeats.length > 0 &&
      String(selectedSeats[0]?.tier?.id) !== String(tierMeta.tier.id)
    ) {
      setSelectedSeats([]);
      setWarningMessage(
        `Đã chuyển sang khu vực "${tierMeta.tier.name}". Vui lòng chọn ghế mong muốn trên sơ đồ.`
      );
    }
  };

  const handleSeatClick = (seat) => {
    if (hasDraggedRef.current) return;
    setWarningMessage('');

    if (seat.isBooked) {
      setWarningMessage(`Ghế ${seat.id} đã bán. Vui lòng chọn ghế khác.`);
      return;
    }

    if (!seat.isBookable) {
      setWarningMessage(
        seat.availability?.statusReason || 'Hạng vé này hiện không thể đặt.'
      );
      return;
    }

    const isAlreadySelected = selectedSeats.some((s) => s.id === seat.id);
    if (isAlreadySelected) {
      setSelectedSeats((prev) => prev.filter((s) => s.id !== seat.id));
      return;
    }

    if (
      selectedSeats.length > 0 &&
      String(selectedSeats[0]?.tier?.id) !== String(seat.tier.id)
    ) {
      setActiveTierId(seat.tier.id);
      setSelectedSeats([seat]);
      return;
    }

    const limit = seat.availability?.orderLimit || 8;
    if (selectedSeats.length >= limit) {
      setWarningMessage(
        `Số lượng vé tối đa cho mỗi đơn ở hạng "${seat.tier.name}" là ${limit} vé.`
      );
      return;
    }

    setActiveTierId(seat.tier.id);
    setSelectedSeats((prev) => [...prev, seat]);
  };

  const handleConfirm = () => {
    if (selectedSeats.length === 0) {
      setWarningMessage('Vui lòng chọn ít nhất 1 ghế trước khi tiếp tục.');
      return;
    }
    const primaryTier = selectedSeats[0]?.tier;
    onConfirmSeats(selectedSeats, primaryTier);
    onClose();
  };

  const totalAmount = selectedSeats.reduce(
    (sum, s) => sum + (Number(s.tier?.price) || 0),
    0
  );

  const categoryLabel = liveEvent?.category
    ? CATEGORY_LABELS[liveEvent.category] || liveEvent.category
    : null;

  const maxAttendeesCount = Number(liveEvent?.maxAttendees);
  const hasValidMaxAttendees = Number.isFinite(maxAttendeesCount) && maxAttendeesCount > 0;
  const eventTags = Array.isArray(liveEvent?.tags) ? liveEvent.tags.filter(Boolean) : [];
  const eventImageUrl = eventService.getEventImageUrl(liveEvent);
  const formattedEventDate = formatEventDateTime(liveEvent?.startDate);
  const eventLocation = liveEvent?.isOnline || liveEvent?.eventFormat === 'ONLINE'
    ? 'Trực tuyến (Online)'
    : [liveEvent?.venue, liveEvent?.city].filter(Boolean).join(', ');

  const selectedSectorLabels = useMemo(() => {
    if (!selectedSeats || selectedSeats.length === 0) return '';
    const sectors = [];
    selectedSeats.forEach((s) => {
      const sec = s.sectorCode || (s.id ? s.id.split('-')[0] : '');
      if (sec && !sectors.includes(sec)) {
        sectors.push(sec);
      }
    });
    if (sectors.length === 0) return '';
    sectors.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (sectors.length === 1) return `Khu vực ${sectors[0]}`;
    return `Khu vực ${sectors.join(', ')}`;
  }, [selectedSeats]);

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[999] flex items-center justify-center p-2 sm:p-4 lg:p-6 bg-slate-950/55 backdrop-blur-[2px]"
    >
      <Motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.2 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        className="relative w-full max-w-[1160px] bg-white rounded-[28px] shadow-[0_25px_70px_rgba(15,23,42,0.22)] border border-slate-100 overflow-hidden flex flex-col max-h-[94dvh]"
      >
        {/* ================= HEADER: ĐẶT VÉ SỰ KIỆN ================= */}
        <header className="px-6 py-3 sm:py-3.5 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <Ticket className="w-6 h-6 text-[#5c46e5] stroke-[2.2] shrink-0" />
            <h1
              id="booking-modal-title"
              className="text-base sm:text-[17px] font-extrabold text-slate-900 tracking-tight"
            >
              Đặt vé sự kiện
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ đặt vé"
            className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* ================= MAIN 2-COLUMN BODY ================= */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* -------- LEFT COLUMN: EVENT CARD + AMPHITHEATER SEAT MAP -------- */}
          <div className="flex-1 px-5 sm:px-6 pt-3 pb-5 sm:pt-3.5 sm:pb-6 flex flex-col gap-3.5 min-w-0 lg:overflow-y-auto">
            {/* 1. Event Summary Card */}
            <div className="bg-[#f6f6fb] rounded-[14px] overflow-hidden flex flex-col sm:flex-row items-stretch border border-indigo-50/80">
              {eventImageUrl && (
                <div className="w-full sm:w-56 shrink-0 relative min-h-[140px] sm:min-h-full">
                  <img
                    src={eventImageUrl}
                    alt={liveEvent?.title || 'Event banner'}
                    className="w-full h-full object-cover absolute inset-0"
                  />
                </div>
              )}

              <div className="min-w-0 flex-1 p-3.5 sm:p-4 space-y-1.5 flex flex-col justify-center">
                {liveEvent?.title && (
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug truncate">
                    {liveEvent.title}
                  </h2>
                )}

                {formattedEventDate && (
                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs sm:text-[13px] text-slate-600 font-medium">
                    <div className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="leading-none translate-y-[1px]">{formattedEventDate.dateStr}</span>
                    </div>
                    {formattedEventDate.timeStr && (
                      <div className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="leading-none translate-y-[1px]">{formattedEventDate.timeStr}</span>
                      </div>
                    )}
                  </div>
                )}

                {eventLocation && (
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-slate-600 font-medium">
                    <MapPin className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="truncate">{eventLocation}</span>
                  </div>
                )}

                {/* Event Metadata Pills (Only rendered when real API data exists) */}
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  {categoryLabel && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] bg-white border border-indigo-100/80 text-xs font-semibold text-slate-700 shadow-2xs">
                      <Music className="w-3.5 h-3.5 text-[#5c46e5]" />
                      {categoryLabel}
                    </span>
                  )}

                  {eventTags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] bg-white border border-indigo-100/80 text-xs font-semibold text-slate-700 shadow-2xs"
                    >
                      <Star className="w-3.5 h-3.5 text-[#5c46e5] fill-[#5c46e5]" />
                      {tag}
                    </span>
                  ))}

                  {hasValidMaxAttendees && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] bg-white border border-indigo-100/80 text-xs font-semibold text-slate-700 shadow-2xs">
                      <Users className="w-3.5 h-3.5 text-[#5c46e5]" />
                      {maxAttendeesCount.toLocaleString('vi-VN')} người tham dự
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Section Title & Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2">
                <Armchair className="w-4 h-4 text-[#5c46e5] shrink-0" />
                <span className="text-sm font-bold text-slate-900 leading-none">
                  Chọn khu vực ghế
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
                {sortedTiers.map((tierMeta) => (
                  <button
                    key={tierMeta.tier.id}
                    type="button"
                    onClick={() => handleSelectTierCard(tierMeta)}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 transition cursor-pointer leading-none"
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: tierMeta.colorMeta.dotHex }}
                    />
                    <span>{tierMeta.tier.name}</span>
                  </button>
                ))}
                <div className="inline-flex items-center gap-1.5 leading-none">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: SELECTED_SEAT_COLOR }}
                  />
                  <span className="text-slate-600 font-medium">Đang chọn</span>
                </div>
                <div className="inline-flex items-center gap-1.5 leading-none">
                  <span className="w-3 h-3 rounded-full bg-slate-300 shrink-0" />
                  <span className="text-slate-500">Đã bán</span>
                </div>
              </div>
            </div>

            {/* 3. Fan-Shaped Amphitheater Seat Map Viewport */}
            <div
              ref={viewportRef}
              className={`relative bg-white border border-slate-200/80 rounded-2xl overflow-hidden flex-1 min-h-[300px] flex items-center justify-center select-none ${zoomLevel > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
                }`}
              onMouseDown={handleViewportMouseDown}
              onTouchStart={handleViewportTouchStart}
            >
              {/* Left Floating Zoom Control Pill */}
              <div
                className="absolute left-3.5 top-3.5 z-20 bg-white border border-slate-200/90 rounded-xl shadow-xs flex flex-col divide-y divide-slate-100 overflow-hidden"
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomLevel((z) => Math.min(2.0, +(z + 0.16).toFixed(2)));
                  }}
                  aria-label="Phóng to"
                  className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomLevel((z) => {
                      const next = Math.max(0.75, +(z - 0.16).toFixed(2));
                      if (next <= 1) setPanOffset({ x: 0, y: 0 });
                      return next;
                    });
                  }}
                  aria-label="Thu nhỏ"
                  className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
              </div>

              {/* SVG Fan-Shaped Seating Bowl */}
              <div className="w-full h-full overflow-hidden flex items-center justify-center px-4 pt-2.5 pb-3">
                <svg
                  viewBox={amphitheaterLayout.viewBox}
                  preserveAspectRatio="xMidYMin meet"
                  style={{
                    transform: `translate(${effectivePan.x}px, ${effectivePan.y}px) scale(${zoomLevel})`,
                    transformOrigin: 'center center',
                    transition: isDragging ? 'none' : 'transform 200ms ease-out'
                  }}
                  className="w-full h-full min-h-[280px] max-h-[410px] pointer-events-auto"
                >
                  {/* Curved Trapezoid Stage */}
                  <g>
                    <path
                      d={amphitheaterLayout.stagePath}
                      fill="#4b4e54"
                    />
                    <g transform={amphitheaterLayout.stageIconTransform}>
                      <polygon points="8,18 2,30 14,30" fill="rgba(255,255,255,0.45)" />
                      <polygon points="22,18 16,30 28,30" fill="rgba(255,255,255,0.45)" />
                      <circle cx="8" cy="17" r="2.5" fill="#ffffff" />
                      <circle cx="22" cy="17" r="2.5" fill="#ffffff" />
                      <rect x="0" y="30" width="30" height="3" rx="1.5" fill="#ffffff" />
                    </g>
                    <text
                      x={amphitheaterLayout.stageTextX}
                      y={amphitheaterLayout.stageTextY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontSize={amphitheaterLayout.stageFontSize}
                      fontWeight="800"
                      letterSpacing="0.06em"
                    >
                      SÂN KHẤU
                    </text>
                  </g>

                  {/* Amphitheater Seats */}
                  <g>
                    {amphitheaterSeats.map((seat) => {
                      const isSelected = selectedSeats.some((s) => s.id === seat.id);
                      const isHovered = hoveredSeat?.id === seat.id;
                      const isActiveTier =
                        selectedSeats.length === 0 ||
                        !activeTierMeta ||
                        String(seat.tier.id) === String(activeTierMeta.tier.id);

                      const fillHex = seat.isBooked
                        ? '#d5d9e0'
                        : isHovered
                          ? seat.colorMeta.hoverHex
                          : seat.colorMeta.dotHex;

                      const baseR = amphitheaterLayout.seatRadius;

                      return (
                        <g
                          key={seat.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSeatClick(seat);
                          }}
                          onMouseEnter={() => !isDragging && setHoveredSeat(seat)}
                          onMouseLeave={() => setHoveredSeat(null)}
                          style={{
                            cursor: isDragging
                              ? 'grabbing'
                              : seat.isBooked
                                ? 'not-allowed'
                                : 'default',
                            opacity: seat.isBooked ? 0.85 : isActiveTier ? 1 : 0.65,
                            outline: 'none'
                          }}
                        >
                          {/* Invisible expanded hit-target circle for effortless clicking */}
                          <circle
                            cx={seat.x}
                            cy={seat.y}
                            r={+(baseR * 2.2).toFixed(2)}
                            fill="transparent"
                            style={{ pointerEvents: 'all' }}
                          />
                          {isSelected ? (
                            <circle
                              cx={seat.x}
                              cy={seat.y}
                              r={+(baseR * 1.25).toFixed(2)}
                              fill={SELECTED_SEAT_COLOR}
                            />
                          ) : (
                            <circle
                              cx={seat.x}
                              cy={seat.y}
                              r={isHovered && !seat.isBooked ? +(baseR * 1.15).toFixed(2) : baseR}
                              fill={fillHex}
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>
                </svg>
              </div>
            </div>

            {/* 4. Bottom Guidance / Warning Note */}
            <div
              className={`flex items-center gap-2 text-xs sm:text-[13px] font-medium pt-0.5 ${warningMessage ? 'text-amber-700' : 'text-slate-500'
                }`}
            >
              <Info
                className={`w-4 h-4 shrink-0 ${warningMessage ? 'text-amber-600' : 'text-[#5c46e5]'
                  }`}
              />
              <span className="leading-normal">
                {warningMessage ||
                  `Vui lòng chọn khu vực và ghế mong muốn. Số lượng vé tối đa cho mỗi đơn là ${effectiveMaxLimit} vé.`}
              </span>
            </div>
          </div>

          {/* -------- RIGHT COLUMN: THÔNG TIN VÉ & VÉ ĐÃ CHỌN -------- */}
          <aside className="w-full lg:w-[390px] border-t lg:border-t-0 lg:border-l border-slate-100 px-5 sm:px-6 pt-3 pb-5 sm:pt-3.5 sm:pb-6 flex flex-col justify-between bg-white shrink-0 lg:overflow-y-auto">
            <div className="space-y-6">
              {/* 1. Thông tin vé (Radio Tier Cards from API) */}
              <div>
                <div className="flex items-center gap-2 mb-3.5">
                  <Ticket className="w-5 h-5 text-[#5c46e5] stroke-[2.2] shrink-0" />
                  <h2 className="text-[15px] font-extrabold text-slate-900">Thông tin vé</h2>
                </div>

                <div className="space-y-3">
                  {sortedTiers.map((tierMeta) => {
                    const { tier, availability } = tierMeta;
                    const isSelectedTier =
                      selectedSeats.length > 0 &&
                      String(selectedSeats[0]?.tier?.id) === String(tier.id);
                    const isViewingTier =
                      selectedSeats.length === 0 &&
                      String(activeTierMeta?.tier?.id) === String(tier.id);

                    return (
                      <div
                        key={tier.id}
                        onClick={() => handleSelectTierCard(tierMeta)}
                        className={`relative rounded-2xl p-4 transition-all cursor-pointer ${isSelectedTier
                            ? 'border-2 border-[#5c46e5] bg-[#f4f3fe] shadow-2xs'
                            : isViewingTier
                              ? 'border-2 border-indigo-300 bg-indigo-50/30 shadow-2xs'
                              : 'border border-slate-200 bg-white hover:border-indigo-200'
                          } ${!availability.isBookable ? 'opacity-60' : ''}`}
                      >
                        {isSelectedTier && (
                          <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-[#e0ddfb] text-[#4f46e5] text-[10px] font-bold">
                            Đang chọn
                          </span>
                        )}
                        {!isSelectedTier && isViewingTier && (
                          <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-indigo-100 text-[#5c46e5] text-[10px] font-bold border border-indigo-200/80">
                            Đang xem khu vực
                          </span>
                        )}

                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold text-slate-900">
                              {tier.name}
                            </div>
                            <div className="text-xs font-medium mt-1 text-slate-500">
                              {availability.isBookable
                                ? `Còn ${availability.remaining}/${availability.total} vé`
                                : availability.statusReason}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[15px] font-extrabold text-slate-900 tabular-nums">
                              {formatCurrencyVnd(tier.price, { allowFree: true })}
                            </div>
                            <div className="text-xs text-slate-400 font-medium mt-0.5">
                              / vé
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Vé đã chọn */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <ShoppingCart className="w-4 h-4 text-[#5c46e5]" />
                  <h2 className="text-[15px] font-extrabold text-slate-900">Vé đã chọn</h2>
                </div>

                {selectedSeats.length === 0 ? (
                  <div className="py-4 px-3 text-center text-xs text-slate-400">
                    Chưa chọn ghế nào. Nhấn vào chấm ghế trên sơ đồ hoặc chọn hạng vé phía trên.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-extrabold text-slate-900 leading-snug break-words flex-1 min-w-0">
                        <span>{activeTierMeta?.tier?.name}</span>
                        {selectedSectorLabels ? (
                          <span className="font-bold text-slate-800">
                            {' '}– {selectedSectorLabels}
                          </span>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedSeats([])}
                        aria-label="Xóa vé đã chọn"
                        className="text-slate-400 hover:text-rose-500 transition cursor-pointer shrink-0 p-0.5"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-xs text-slate-500 font-medium mt-1.5 break-words">
                      Ghế: {selectedSeats.map((s) => s.id).join(', ')}
                    </div>

                    <div className="flex items-center justify-between mt-3.5 pt-2.5 border-t border-slate-100 text-sm">
                      <div className="font-bold text-slate-700">
                        Số lượng: <span className="font-extrabold text-slate-900 tabular-nums">{selectedSeats.length}</span>
                      </div>

                      <span className="font-extrabold text-slate-900 tabular-nums">
                        {formatCurrencyVnd(totalAmount)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Tổng tiền & Xác nhận chọn ghế */}
            <div className="mt-6 bg-[#f7f7fc] rounded-2xl p-4 space-y-4 border border-indigo-50/80">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-700">Tổng tiền</span>
                <span className="text-xl font-black text-[#4f46e5] tabular-nums">
                  {selectedSeats.length === 0 ? '0đ' : formatCurrencyVnd(totalAmount)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleConfirm}
                disabled={selectedSeats.length === 0}
                className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#5c46e5] to-[#4f46e5] hover:from-[#4e38d8] hover:to-[#4338ca] text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-500/25 active:scale-[0.99] transition flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>{selectedSeats.length > 0 ? `Xác nhận chọn ${selectedSeats.length} ghế` : 'Xác nhận chọn ghế'}</span>
              </button>
            </div>
          </aside>
        </div>
      </Motion.div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

const SeatSelectionModal = ({
  isOpen,
  onClose,
  event,
  selectedTicketTypeId,
  currentSelectedSeats = [],
  onConfirmSeats,
  onEventRefreshed
}) => {
  if (!isOpen) return null;

  return (
    <SeatSelectionDialog
      onClose={onClose}
      initialEvent={event}
      selectedTicketTypeId={selectedTicketTypeId}
      currentSelectedSeats={currentSelectedSeats}
      onConfirmSeats={onConfirmSeats}
      onEventRefreshed={onEventRefreshed}
    />
  );
};

export default SeatSelectionModal;
