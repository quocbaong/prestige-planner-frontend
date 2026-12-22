import React, { useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import {
  FIXTURE_TYPES,
  LAYOUT_TYPES,
  SEAT_STATUSES,
  SEAT_TRAITS,
  SEAT_TRAIT_LABELS,
  STAGE_SHAPES,
  TIER_PALETTE,
} from '@/lib/seatMap/simpleSeatMap';
import { eventService } from '@/services/events/eventService';

const FIXTURE_STYLES = {
  [FIXTURE_TYPES.PILLAR]: { fill: '#cbd5e1', stroke: '#475569', text: '#1e293b' },
  [FIXTURE_TYPES.FOH]: { fill: '#e0e7ff', stroke: '#4338ca', text: '#312e81' },
  [FIXTURE_TYPES.EXIT]: { fill: '#dcfce7', stroke: '#15803d', text: '#14532d' },
  [FIXTURE_TYPES.ENTRANCE]: { fill: '#fef3c7', stroke: '#b45309', text: '#78350f' },
};

/**
 * Unified interactive SVG Seat Map Renderer:
 * - Multi-floor level switcher tabs
 * - Stage shapes: RECT, CURVED, T_SHAPE
 * - Fixtures (PILLAR, FOH, EXIT, ENTRANCE) with drag-to-reposition in edit mode
 * - Seat traits (WHEELCHAIR, RESTRICTED_VIEW) & statuses (AVAILABLE, BROKEN, BLOCKED, HELD, SOLD)
 */
const SeatMapCanvas = ({
  seatMap,
  mode = 'book',
  ticketTypes = [],
  takenSeats = {},
  selectedSeatKeys = [],
  activeLevelId: controlledLevelId,
  onLevelChange,
  onSeatClick,
  onFixtureMove,
  onFixtureDelete,
  blueprintOpacity = 0.25,
  className = 'h-[460px]',
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draggingCanvas, setDraggingCanvas] = useState(false);
  const [draggingFixture, setDraggingFixture] = useState(null);
  const [hoveredSeat, setHoveredSeat] = useState(null);
  const [internalLevelId, setInternalLevelId] = useState('F1');
  const svgRef = useRef(null);
  const dragStartRef = useRef(null);
  const movedRef = useRef(false);

  const levels = useMemo(() => {
    if (Array.isArray(seatMap?.levels) && seatMap.levels.length > 0) return seatMap.levels;
    return [{ id: 'F1', name: 'Tầng 1' }];
  }, [seatMap?.levels]);

  const currentLevelId = useMemo(() => {
    const candidate = controlledLevelId || internalLevelId;
    if (levels.some((l) => l.id === candidate)) return candidate;
    return levels[0].id;
  }, [controlledLevelId, internalLevelId, levels]);

  const setLevel = (id) => {
    setInternalLevelId(id);
    if (onLevelChange) onLevelChange(id);
  };

  const selectedSet = useMemo(() => new Set(selectedSeatKeys), [selectedSeatKeys]);

  const tierMap = useMemo(() => {
    const map = {};
    ticketTypes.forEach((t, idx) => {
      const id = String(t.clientTicketTypeKey || t.id);
      map[id] = {
        ...t,
        color: t.color || TIER_PALETTE[idx % TIER_PALETTE.length],
      };
    });
    return map;
  }, [ticketTypes]);

  const width = seatMap?.width || 1040;
  const height = seatMap?.height || 700;
  const seats = useMemo(() => {
    const all = Array.isArray(seatMap?.seats) ? seatMap.seats : [];
    return all.filter((s) => (s.levelId || 'F1') === currentLevelId);
  }, [seatMap?.seats, currentLevelId]);

  const tables = useMemo(() => {
    const all = Array.isArray(seatMap?.tables) ? seatMap.tables : [];
    return all.filter((t) => (t.levelId || 'F1') === currentLevelId);
  }, [seatMap?.tables, currentLevelId]);

  const fixtures = useMemo(() => {
    const all = Array.isArray(seatMap?.fixtures) ? seatMap.fixtures : [];
    return all.filter((f) => (f.levelId || 'F1') === currentLevelId);
  }, [seatMap?.fixtures, currentLevelId]);

  const blueprintUrl = seatMap?.blueprintUrl
    ? eventService.resolveMediaUrl(seatMap.blueprintUrl)
    : '';

  const rowMarkers = useMemo(() => {
    if (seatMap?.layoutType === LAYOUT_TYPES.GALA) return [];
    const byRow = new Map();
    seats.forEach((s) => {
      if (!s.row) return;
      const cur = byRow.get(s.row);
      if (!cur || s.x < cur.minX) {
        byRow.set(s.row, { row: s.row, minX: s.x, y: s.y });
      }
    });
    return Array.from(byRow.values());
  }, [seats, seatMap?.layoutType]);

  const toSvgCoords = (clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * width;
    const y = ((clientY - rect.top) / rect.height) * height;
    return { x: Math.round(x), y: Math.round(y) };
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.14 : -0.14;
    setZoom((prev) => Math.max(0.55, Math.min(2.6, Number((prev + delta).toFixed(2)))));
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0 || draggingFixture) return;
    setDraggingCanvas(true);
    movedRef.current = false;
    dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y, sx: e.clientX, sy: e.clientY };
  };

  const handlePointerMove = (e) => {
    if (draggingFixture && mode === 'edit' && onFixtureMove) {
      const pt = toSvgCoords(e.clientX, e.clientY);
      onFixtureMove(draggingFixture.id, Math.max(20, Math.min(width - 40, pt.x - draggingFixture.ox)), Math.max(20, Math.min(height - 30, pt.y - draggingFixture.oy)));
      return;
    }
    if (!draggingCanvas || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.sx;
    const dy = e.clientY - dragStartRef.current.sy;
    if (Math.hypot(dx, dy) > 4) movedRef.current = true;
    setPan({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handlePointerUp = () => {
    setDraggingCanvas(false);
    setDraggingFixture(null);
    dragStartRef.current = null;
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const getSeatVisual = (seat) => {
    if (seat.status === SEAT_STATUSES.BROKEN) {
      return { fill: '#fee2e2', stroke: '#ef4444', text: '#b91c1c', disabled: mode === 'book' || mode === 'tier', badge: '✕' };
    }
    if (seat.status === SEAT_STATUSES.BLOCKED) {
      return { fill: '#e2e8f0', stroke: '#94a3b8', text: '#64748b', disabled: mode === 'book' || mode === 'tier', badge: '—' };
    }

    if (mode === 'book') {
      const taken = takenSeats?.[seat.seatKey];
      if (taken === 'SOLD') {
        return { fill: '#cbd5e1', stroke: '#94a3b8', text: '#64748b', disabled: true, badge: '×' };
      }
      if (taken === 'HELD') {
        return { fill: '#fef3c7', stroke: '#f59e0b', text: '#b45309', disabled: true, badge: '•' };
      }
      if (selectedSet.has(seat.seatKey)) {
        return { fill: '#4f46e5', stroke: '#312e81', text: '#ffffff', disabled: false, selected: true };
      }
      const tier = seat.ticketTypeId ? tierMap[String(seat.ticketTypeId)] : null;
      if (ticketTypes.length > 0 && seat.ticketTypeId && !tier) {
        return { fill: '#e2e8f0', stroke: '#94a3b8', text: '#64748b', disabled: true };
      }
      const color = tier?.color || '#6366f1';
      return { fill: `${color}22`, stroke: color, text: color, disabled: false };
    }

    if (mode === 'tier') {
      const tier = seat.ticketTypeId ? tierMap[String(seat.ticketTypeId)] : null;
      if (tier) {
        return { fill: tier.color, stroke: '#1e293b', text: '#ffffff', disabled: false };
      }
      return { fill: '#f8fafc', stroke: '#94a3b8', text: '#475569', disabled: false };
    }

    if (seat.trait === SEAT_TRAITS.WHEELCHAIR) {
      return { fill: '#e0f2fe', stroke: '#0284c7', text: '#0369a1', disabled: false };
    }
    if (seat.trait === SEAT_TRAITS.RESTRICTED_VIEW) {
      return { fill: '#fef3c7', stroke: '#d97706', text: '#b45309', disabled: false };
    }
    return { fill: '#eef2ff', stroke: '#4f46e5', text: '#3730a3', disabled: false };
  };

  const stageShape = seatMap?.stageShape || (seatMap?.layoutType === LAYOUT_TYPES.THEATER ? STAGE_SHAPES.CURVED : STAGE_SHAPES.RECT);

  return (
    <div className={`relative w-full overflow-hidden !rounded-[12px] border border-slate-200 bg-slate-50 select-none ${className}`}>
      {/* Level tabs */}
      {levels.length > 1 && (
        <div className="absolute top-3 left-3 z-20 flex items-center gap-1 !rounded-[10px] bg-white/95 p-1 shadow-sm border border-slate-200">
          {levels.map((lv) => (
            <button
              key={lv.id}
              type="button"
              onClick={() => setLevel(lv.id)}
              className={`px-2.5 py-1 !rounded-[8px] text-[11px] font-bold transition cursor-pointer ${
                currentLevelId === lv.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {lv.name}
            </button>
          ))}
        </div>
      )}

      {/* Zoom controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1 !rounded-[10px] bg-white/95 p-1 shadow-sm border border-slate-200">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
          title="Phóng to"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <span className="px-1.5 text-[11px] font-bold text-slate-600 min-w-[42px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.2).toFixed(2))))}
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
          title="Thu nhỏ"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
          title="Đặt lại góc nhìn"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Hover tooltip */}
      {hoveredSeat && (
        <div className="absolute bottom-3 left-3 z-20 pointer-events-none rounded-xl bg-slate-900/95 text-white px-3 py-2 text-xs shadow-lg max-w-xs">
          <div className="font-bold">{hoveredSeat.label}</div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            {hoveredSeat.status === SEAT_STATUSES.BROKEN
              ? 'Ghế hỏng (không mở bán)'
              : hoveredSeat.status === SEAT_STATUSES.BLOCKED
              ? 'Khóa / Vướng cột (không mở bán)'
              : mode === 'book' && takenSeats?.[hoveredSeat.seatKey] === 'SOLD'
              ? 'Đã bán'
              : mode === 'book' && takenSeats?.[hoveredSeat.seatKey] === 'HELD'
              ? 'Đang được giữ chờ thanh toán'
              : hoveredSeat.ticketTypeId && tierMap[String(hoveredSeat.ticketTypeId)]
              ? `${tierMap[String(hoveredSeat.ticketTypeId)].name} · ${
                  Number(tierMap[String(hoveredSeat.ticketTypeId)].price || 0) === 0
                    ? 'Miễn phí'
                    : `${Number(tierMap[String(hoveredSeat.ticketTypeId)].price).toLocaleString('vi-VN')} đ`
                }`
              : 'Ghế khả dụng'}
          </div>
          {hoveredSeat.trait && hoveredSeat.trait !== SEAT_TRAITS.STANDARD && (
            <div className="text-[10px] font-bold text-amber-300 mt-0.5">
              Lưu ý: {SEAT_TRAIT_LABELS[hoveredSeat.trait] || hoveredSeat.trait}
            </div>
          )}
        </div>
      )}

      <div
        className={`w-full h-full ${draggingCanvas ? 'cursor-grabbing' : 'cursor-grab'}`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-full"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          {/* Optional Survey Blueprint Image Overlay */}
          {blueprintUrl && (
            <image
              href={blueprintUrl}
              x={0}
              y={0}
              width={width}
              height={height}
              preserveAspectRatio="xMidYMid meet"
              opacity={blueprintOpacity}
            />
          )}

          {/* Stage */}
          {stageShape === STAGE_SHAPES.CURVED ? (
            <g>
              <path
                d={`M ${width * 0.2} 24 L ${width * 0.8} 24 L ${width * 0.8} 62 Q ${width * 0.5} 126 ${width * 0.2} 62 Z`}
                fill="#1e293b"
              />
              <text x={width / 2} y={64} textAnchor="middle" fill="#f8fafc" fontSize="15" fontWeight="800" letterSpacing="3">
                {seatMap?.stageLabel || 'SÂN KHẤU'}
              </text>
            </g>
          ) : stageShape === STAGE_SHAPES.T_SHAPE ? (
            <g>
              <polygon
                points={`${width * 0.2},26 ${width * 0.8},26 ${width * 0.8},82 ${width * 0.56},82 ${width * 0.56},176 ${width * 0.44},176 ${width * 0.44},82 ${width * 0.2},82`}
                fill="#1e293b"
              />
              <text x={width / 2} y={60} textAnchor="middle" fill="#f8fafc" fontSize="15" fontWeight="800" letterSpacing="3">
                {seatMap?.stageLabel || 'SÂN KHẤU'}
              </text>
            </g>
          ) : (
            <g>
              <rect x={width * 0.22} y={26} width={width * 0.56} height={56} rx={14} fill="#1e293b" />
              <text x={width / 2} y={60} textAnchor="middle" fill="#f8fafc" fontSize="15" fontWeight="800" letterSpacing="3">
                {seatMap?.stageLabel || 'SÂN KHẤU'}
              </text>
            </g>
          )}

          {/* Architectural Fixtures (Pillars, FOH, Exits, Entrances) */}
          {fixtures.map((f) => {
            const st = FIXTURE_STYLES[f.type] || FIXTURE_STYLES[FIXTURE_TYPES.PILLAR];
            const isCircle = f.type === FIXTURE_TYPES.PILLAR;
            return (
              <g
                key={f.id}
                transform={`translate(${f.x}, ${f.y})`}
                onPointerDown={(e) => {
                  if (mode !== 'edit' || !onFixtureMove) return;
                  e.stopPropagation();
                  const pt = toSvgCoords(e.clientX, e.clientY);
                  setDraggingFixture({ id: f.id, ox: pt.x - f.x, oy: pt.y - f.y });
                }}
                onDoubleClick={(e) => {
                  if (mode !== 'edit' || !onFixtureDelete) return;
                  e.stopPropagation();
                  onFixtureDelete(f.id);
                }}
                style={{ cursor: mode === 'edit' ? 'move' : 'default' }}
              >
                {isCircle ? (
                  <>
                    <circle cx={0} cy={0} r={f.radius || 18} fill={st.fill} stroke={st.stroke} strokeWidth="2" />
                    <text x={0} y={4} textAnchor="middle" fill={st.text} fontSize="9" fontWeight="800" pointerEvents="none">
                      {f.label || 'CỘT'}
                    </text>
                  </>
                ) : (
                  <>
                    <rect x={0} y={0} width={f.width || 90} height={f.height || 30} rx={8} fill={st.fill} stroke={st.stroke} strokeWidth="1.5" />
                    <text x={(f.width || 90) / 2} y={(f.height || 30) / 2 + 4} textAnchor="middle" fill={st.text} fontSize="10" fontWeight="800" pointerEvents="none">
                      {f.label}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* Gala round tables */}
          {tables.map((t) => (
            <g key={t.id}>
              <circle cx={t.x} cy={t.y} r={t.radius} fill="#ffffff" stroke="#cbd5e1" strokeWidth="2.5" />
              <text x={t.x} y={t.y + 4} textAnchor="middle" fill="#334155" fontSize="12" fontWeight="800">
                {t.label}
              </text>
            </g>
          ))}

          {/* Row Labels */}
          {rowMarkers.map((m) => (
            <text key={m.row} x={m.minX - 28} y={m.y + 4} textAnchor="middle" fill="#64748b" fontSize="11" fontWeight="800">
              {m.row}
            </text>
          ))}

          {/* Seats */}
          {seats.map((seat) => {
            const v = getSeatVisual(seat);
            const hasWheelchair = seat.trait === SEAT_TRAITS.WHEELCHAIR && seat.status === SEAT_STATUSES.AVAILABLE;
            const hasRestricted = seat.trait === SEAT_TRAITS.RESTRICTED_VIEW && seat.status === SEAT_STATUSES.AVAILABLE;
            return (
              <g
                key={seat.seatKey}
                transform={`translate(${seat.x}, ${seat.y})`}
                onMouseEnter={() => setHoveredSeat(seat)}
                onMouseLeave={() => setHoveredSeat(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (movedRef.current || v.disabled || !onSeatClick) return;
                  onSeatClick(seat);
                }}
                style={{ cursor: v.disabled ? 'not-allowed' : 'pointer' }}
              >
                <rect
                  x={-12}
                  y={-12}
                  width={24}
                  height={24}
                  rx={6}
                  fill={v.fill}
                  stroke={v.stroke}
                  strokeWidth={v.selected ? 2.5 : 1.5}
                />
                <text
                  x={0}
                  y={3.5}
                  textAnchor="middle"
                  fill={v.text}
                  fontSize="9"
                  fontWeight="800"
                  pointerEvents="none"
                >
                  {v.badge || seat.number}
                </text>
                {hasWheelchair && (
                  <circle cx={9} cy={-9} r={4.5} fill="#0284c7" stroke="#ffffff" strokeWidth="1" />
                )}
                {hasRestricted && (
                  <circle cx={9} cy={-9} r={4.5} fill="#f59e0b" stroke="#ffffff" strokeWidth="1" />
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export default SeatMapCanvas;
