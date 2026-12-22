import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Armchair, RefreshCw, AlertCircle } from 'lucide-react';
import SeatMapCanvas from '@/components/seatMap/SeatMapCanvas';
import { ticketService } from '@/services/attendee/ticketService';
import { TIER_PALETTE } from '@/lib/seatMap/simpleSeatMap';

const SeatSelectionModal = ({
  isOpen,
  onClose,
  event,
  selectedTicketTypeId,
  currentSelectedSeats = [],
  onConfirmSeats,
  maxSeatsAllowed = 10,
  maxPerOrder = 10,
}) => {
  const [takenSeats, setTakenSeats] = useState({});
  const [loadingTaken, setLoadingTaken] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState([]);

  const limit = Math.max(1, Number(maxSeatsAllowed || maxPerOrder) || 10);
  const ticketTypes = useMemo(
    () => (Array.isArray(event?.ticketTypes) ? event.ticketTypes : []),
    [event?.ticketTypes]
  );

  const tierById = useMemo(() => {
    const map = {};
    ticketTypes.forEach((tt, idx) => {
      map[String(tt.id)] = {
        ...tt,
        color: TIER_PALETTE[idx % TIER_PALETTE.length],
      };
    });
    return map;
  }, [ticketTypes]);

  const fetchTakenSeats = async () => {
    if (!event?.id) return;
    try {
      setLoadingTaken(true);
      setLoadError('');
      const res = await ticketService.getTakenSeats(event.id);
      const map = res?.data && typeof res.data === 'object' ? res.data : {};
      setTakenSeats(map);
      // Automatically drop any previously chosen seat that is now HELD/SOLD
      setSelected((prev) => prev.filter((s) => !map[s.seatKey || s.id]));
    } catch {
      setLoadError('Không thể tải trạng thái ghế thời gian thực. Vui lòng thử lại.');
    } finally {
      setLoadingTaken(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSelected(Array.isArray(currentSelectedSeats) ? currentSelectedSeats : []);
    fetchTakenSeats();
  }, [isOpen, event?.id]);

  if (!isOpen || typeof document === 'undefined') return null;

  const seatMap = event?.seatMap;

  const handleSeatClick = (seat) => {
    const key = seat.seatKey;
    if (takenSeats[key]) return;
    const exists = selected.some((s) => (s.seatKey || s.id) === key);
    if (exists) {
      setSelected((prev) => prev.filter((s) => (s.seatKey || s.id) !== key));
      return;
    }
    if (selected.length >= limit) return;
    const tier =
      (seat.ticketTypeId && tierById[String(seat.ticketTypeId)]) ||
      tierById[String(selectedTicketTypeId)] ||
      ticketTypes[0] ||
      null;
    setSelected((prev) => [
      ...prev,
      {
        id: key,
        seatKey: key,
        label: seat.label || key,
        tier,
      },
    ]);
  };

  const totalAmount = selected.reduce(
    (sum, s) => sum + Number(s.tier?.price || 0),
    0
  );

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-[32px] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Armchair className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black text-slate-900 truncate">
                Chọn ghế ngồi — {event?.venue || event?.title}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                Sơ đồ thực tế của địa điểm · Tối đa {limit} ghế mỗi đơn
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchTakenSeats}
              disabled={loadingTaken}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTaken ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center gap-3 text-xs">
          {ticketTypes.map((tt, idx) => (
            <div key={tt.id} className="flex items-center gap-1.5 font-bold text-slate-700">
              <span
                className="w-3 h-3 rounded-sm border"
                style={{
                  backgroundColor: `${TIER_PALETTE[idx % TIER_PALETTE.length]}22`,
                  borderColor: TIER_PALETTE[idx % TIER_PALETTE.length],
                }}
              />
              <span>{tt.name}</span>
              <span className="text-slate-400 font-semibold">
                ({Number(tt.price || 0) === 0 ? 'Miễn phí' : `${Number(tt.price).toLocaleString('vi-VN')} đ`})
              </span>
            </div>
          ))}
          <div className="flex items-center gap-1.5 font-semibold text-slate-600 ml-auto">
            <span className="w-3 h-3 rounded-sm bg-indigo-600 border border-indigo-900" />
            <span>Ghế đang chọn</span>
            <span className="w-3 h-3 rounded-sm bg-amber-100 border border-amber-500 ml-2" />
            <span>Đang giữ thanh toán</span>
            <span className="w-3 h-3 rounded-sm bg-slate-300 border border-slate-400 ml-2" />
            <span>Đã bán / Khóa</span>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-3">
          {loadError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}

          {seatMap?.seats?.length ? (
            <SeatMapCanvas
              seatMap={seatMap}
              mode="book"
              ticketTypes={ticketTypes}
              takenSeats={takenSeats}
              selectedSeatKeys={selected.map((s) => s.seatKey || s.id)}
              onSeatClick={handleSeatClick}
              className="h-[420px] sm:h-[480px]"
            />
          ) : (
            <div className="py-16 text-center text-sm text-slate-500">
              Sự kiện này không sử dụng sơ đồ ghế ngồi.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-500">
              Ghế đang chọn ({selected.length}/{limit}):
            </div>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {selected.length === 0 ? (
                <span className="text-xs text-slate-400">Chưa chọn ghế nào</span>
              ) : (
                selected.map((s) => (
                  <span
                    key={s.seatKey || s.id}
                    className="px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                  >
                    {s.label || s.seatKey || s.id}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 ml-auto">
            <div className="text-right">
              <div className="text-[11px] font-bold text-slate-400">Tạm tính</div>
              <div className="text-xl font-black text-slate-900">
                {totalAmount === 0 ? 'Miễn phí' : `${totalAmount.toLocaleString('vi-VN')} ₫`}
              </div>
            </div>
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={() => {
                onConfirmSeats(selected);
                onClose();
              }}
              className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-black shadow-md cursor-pointer"
            >
              Xác nhận {selected.length > 0 ? `${selected.length} ghế` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default SeatSelectionModal;
