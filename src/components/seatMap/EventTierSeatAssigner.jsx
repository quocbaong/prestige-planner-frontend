import React, { useMemo, useState } from 'react';
import SeatMapCanvas from './SeatMapCanvas';
import {
  SEAT_STATUSES,
  TIER_PALETTE,
  assignRowsToTier,
  autoDistributeTiers,
  cloneSeatMap,
  computeSeatStats,
  getRowLabels,
} from '@/lib/seatMap/simpleSeatMap';

/**
 * Step 4 component (only shown when Organizer attached a surveyed Seat Map in Step 2).
 * Allows:
 * 1) 1-click auto-distribute seats across all ticket tiers (including AI-generated tiers)
 * 2) Fast Row Range assignment (e.g., Row A -> Row C = VIP)
 * 3) Direct click on individual seats
 */
const EventTierSeatAssigner = ({
  seatMap,
  ticketTypes = [],
  onChangeSeatMap,
  disabled = false,
}) => {
  const rows = useMemo(() => getRowLabels(seatMap), [seatMap]);
  const stats = useMemo(() => computeSeatStats(seatMap), [seatMap]);

  const [selectedTierKey, setSelectedTierKey] = useState(
    () => (ticketTypes[0] ? String(ticketTypes[0].clientTicketTypeKey || ticketTypes[0].id) : '')
  );
  const [startRow, setStartRow] = useState(() => rows[0] || '');
  const [endRow, setEndRow] = useState(() => rows[Math.min(2, Math.max(0, rows.length - 1))] || '');

  const effectiveTierKey = useMemo(() => {
    const exists = ticketTypes.some(
      (t) => String(t.clientTicketTypeKey || t.id) === String(selectedTierKey)
    );
    if (exists) return selectedTierKey;
    return ticketTypes[0] ? String(ticketTypes[0].clientTicketTypeKey || ticketTypes[0].id) : '';
  }, [ticketTypes, selectedTierKey]);

  const handleApplyRowRange = () => {
    if (!effectiveTierKey || !startRow || !endRow) return;
    const next = assignRowsToTier(seatMap, {
      startRow,
      endRow,
      ticketTypeId: effectiveTierKey,
      replace: true,
    });
    onChangeSeatMap(next);
  };

  const handleClearRowRange = () => {
    if (!startRow || !endRow) return;
    const next = assignRowsToTier(seatMap, {
      startRow,
      endRow,
      ticketTypeId: null,
      replace: false,
    });
    onChangeSeatMap(next);
  };

  const handleAutoDistribute = () => {
    if (!ticketTypes.length) return;
    onChangeSeatMap(autoDistributeTiers(seatMap, ticketTypes));
  };

  const handleSeatClick = (seat) => {
    if (disabled || !effectiveTierKey || seat.status !== SEAT_STATUSES.AVAILABLE) return;
    const next = cloneSeatMap(seatMap);
    const target = next.seats.find((s) => s.seatKey === seat.seatKey);
    if (!target) return;
    target.ticketTypeId =
      String(target.ticketTypeId || '') === String(effectiveTierKey) ? null : effectiveTierKey;
    onChangeSeatMap(next);
  };

  const unassignedCount = useMemo(() => {
    const assigned = Object.values(stats.byTier).reduce((sum, n) => sum + n, 0);
    return Math.max(0, stats.available - assigned);
  }, [stats]);

  return (
    <div className="!rounded-[14px] border border-indigo-200 bg-indigo-50/30 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Phân bổ ghế trên sơ đồ cho các hạng vé
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Bấm Tự động chia ghế hoặc gán nhanh theo dãy hàng để khớp số vé mở bán với từng vị trí ghế.
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || ticketTypes.length === 0}
          onClick={handleAutoDistribute}
          className="h-9 px-4 !rounded-[10px] bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs cursor-pointer"
        >
          Tự động chia ghế theo hạng vé
        </button>
      </div>

      {/* Tier legend & active brush */}
      {ticketTypes.length > 0 ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {ticketTypes.map((t, idx) => {
              const key = String(t.clientTicketTypeKey || t.id);
              const color = TIER_PALETTE[idx % TIER_PALETTE.length];
              const count = stats.byTier[key] || 0;
              const active = String(effectiveTierKey) === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedTierKey(key)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 !rounded-[10px] text-xs font-bold border transition cursor-pointer ${
                    active
                      ? 'border-slate-900 bg-white shadow-xs ring-2 ring-indigo-500/20'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
                  <span className="text-slate-800">{t.name}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-black">
                    {count} ghế
                  </span>
                </button>
              );
            })}
            {unassignedCount > 0 && (
              <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl">
                Chưa gán hạng vé: {unassignedCount} ghế
              </span>
            )}
          </div>

          {/* Row range quick assign */}
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-white p-3 !rounded-[10px] border border-slate-200 text-xs">
              <span className="font-bold text-slate-600">Gán nhanh theo hàng/bàn:</span>
              <select
                disabled={disabled}
                value={startRow || rows[0]}
                onChange={(e) => setStartRow(e.target.value)}
                className="h-8 px-2.5 !rounded-[8px] border border-slate-200 font-bold"
              >
                {rows.map((r) => (
                  <option key={r} value={r}>Từ {r}</option>
                ))}
              </select>
              <span className="text-slate-400">→</span>
              <select
                disabled={disabled}
                value={endRow || rows[rows.length - 1]}
                onChange={(e) => setEndRow(e.target.value)}
                className="h-8 px-2.5 !rounded-[8px] border border-slate-200 font-bold"
              >
                {rows.map((r) => (
                  <option key={r} value={r}>Đến {r}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={disabled || !effectiveTierKey}
                onClick={handleApplyRowRange}
                className="h-8 px-3 !rounded-[8px] bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
              >
                Áp dụng
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={handleClearRowRange}
                className="h-8 px-3 !rounded-[8px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                Bỏ gán vùng này
              </button>
              <span className="text-[11px] text-slate-400 ml-auto">
                Hoặc click trực tiếp từng ghế trên sơ đồ bên dưới
              </span>
            </div>
          )}

          <SeatMapCanvas
            seatMap={seatMap}
            mode="tier"
            ticketTypes={ticketTypes}
            onSeatClick={handleSeatClick}
            className="h-[380px]"
          />
        </>
      ) : (
        <p className="text-xs text-slate-500 bg-white p-4 rounded-2xl border border-dashed border-slate-300 text-center">
          Hãy thêm ít nhất 1 hạng vé ở phía trên, sau đó bấm <strong>Tự động chia ghế theo hạng vé</strong>.
        </p>
      )}
    </div>
  );
};

export default EventTierSeatAssigner;

