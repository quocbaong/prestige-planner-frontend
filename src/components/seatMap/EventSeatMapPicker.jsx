import React, { useEffect, useMemo, useState } from 'react';
import { venueService } from '@/services/events/venueService';
import {
  LAYOUT_TYPE_LABELS,
  cloneSeatMap,
  computeSeatStats,
  matchVenuesByLocation,
} from '@/lib/seatMap/simpleSeatMap';

/**
 * Step 2 Seat Map selector placed directly BELOW the 3 original location inputs
 * (Tên địa điểm tổ chức, Thành phố / Tỉnh thành, Địa chỉ chi tiết).
 * - Searches Organizer's surveyed venues using those 3 fields.
 * - If not found, shows notice + button to go to /organizer/venues while preserving draft state.
 * - Defaults to optional (GA / free seating) so AI Copilot standalone flows are 100% unbroken.
 */
const EventSeatMapPicker = ({
  form,
  selectedVenueId,
  seatMap,
  onSelectVenue,
  onClearSeatMap,
  onGoCreateVenue,
  restoredVenueId = '',
  disabled = false,
}) => {
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        setError('');
        const res = await venueService.getVenues();
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setVenues(list);
        if (restoredVenueId) {
          const found = list.find((v) => String(v.id) === String(restoredVenueId));
          if (found && found.seatMap?.seats?.length) {
            onSelectVenue(found, cloneSeatMap(found.seatMap));
          }
        }
      } catch {
        if (active) setError('Không tải được danh sách địa điểm đã khảo sát.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [reloadTick, restoredVenueId]);

  const venuesWithMap = useMemo(
    () => venues.filter((v) => Array.isArray(v.seatMap?.seats) && v.seatMap.seats.length > 0),
    [venues]
  );

  const matchedVenues = useMemo(
    () =>
      matchVenuesByLocation(venuesWithMap, {
        venue: form.venue,
        city: form.city,
        address: form.address,
      }),
    [venuesWithMap, form.venue, form.city, form.address]
  );

  const hasTypedLocation = Boolean(
    form.venue?.trim() || form.city?.trim() || form.address?.trim()
  );
  const selectedVenue = venues.find((v) => String(v.id) === String(selectedVenueId));
  const stats = useMemo(() => (seatMap ? computeSeatStats(seatMap) : null), [seatMap]);

  return (
    <div className="md:col-span-2 !rounded-[12px] border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-800">
            Sơ đồ ghế theo địa điểm khảo sát
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
            Tùy chọn
          </span>
        </div>
        <button
          type="button"
          disabled={loading || disabled}
          onClick={() => setReloadTick((t) => t + 1)}
          className="text-[11px] font-bold text-indigo-700 hover:underline disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Đang tải...' : 'Tải lại danh sách'}
        </button>
      </div>

      <p className="text-[11px] text-slate-500">
        Hệ thống tự động tìm sơ đồ ghế khớp với <strong>Tên địa điểm, Thành phố, Địa chỉ</strong> bạn vừa nhập ở trên. Nếu không chọn sơ đồ, sự kiện sẽ bán vé tự do theo số lượng.
      </p>

      {error && (
        <p className="text-xs text-rose-600 font-semibold">{error}</p>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5">
        <select
          disabled={disabled || loading}
          value={selectedVenueId || ''}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) {
              onClearSeatMap();
              return;
            }
            const picked = venuesWithMap.find((v) => String(v.id) === val);
            if (picked) {
              onSelectVenue(picked, cloneSeatMap(picked.seatMap));
            }
          }}
          className="flex-1 h-10 px-3 !rounded-[10px] border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:border-indigo-500 outline-none disabled:bg-slate-50"
        >
          <option value="">Không dùng sơ đồ ghế (Bán vé tự do theo số lượng)</option>
          {matchedVenues.length > 0 && hasTypedLocation && (
            <optgroup label="Khớp với địa điểm bạn đang nhập">
              {matchedVenues.map((v) => {
                const s = computeSeatStats(v.seatMap);
                return (
                  <option key={v.id} value={v.id}>
                    ★ {v.name} — {v.city} ({s.available} ghế khả dụng)
                  </option>
                );
              })}
            </optgroup>
          )}
          <optgroup label="Tất cả địa điểm đã có sơ đồ ghế">
            {venuesWithMap.map((v) => {
              const s = computeSeatStats(v.seatMap);
              return (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.city} ({s.available} ghế khả dụng)
                </option>
              );
            })}
          </optgroup>
        </select>

        <button
          type="button"
          disabled={disabled}
          onClick={onGoCreateVenue}
          className="h-10 px-4 !rounded-[10px] bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 text-xs font-semibold shrink-0 transition cursor-pointer"
        >
          Tạo sơ đồ mới
        </button>
      </div>

      {/* Auto-match status & guidance */}
      {selectedVenue && stats ? (
        <div className="p-3 !rounded-[10px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            Đang dùng sơ đồ <strong>{selectedVenue.name}</strong> (
            {LAYOUT_TYPE_LABELS[seatMap?.layoutType] || 'Khảo sát'} ·{' '}
            <strong>{stats.available} ghế khả dụng</strong>
            {stats.broken + stats.blocked > 0
              ? `, khóa ${stats.broken + stats.blocked} vị trí hỏng/cột`
              : ''}
            ).
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={onClearSeatMap}
            className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
          >
            Bỏ chọn
          </button>
        </div>
      ) : hasTypedLocation && !loading && matchedVenues.length === 0 ? (
        <div className="p-3 !rounded-[10px] bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            Chưa có sơ đồ khảo sát khớp với <strong>"{form.venue || form.address || form.city}"</strong>. Bạn có thể sang trang Địa điểm tạo sơ đồ trước — dữ liệu đang nhập sẽ được giữ nguyên.
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={onGoCreateVenue}
            className="h-8 px-3 !rounded-[8px] bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
          >
            Sang trang Địa điểm
          </button>
        </div>
      ) : hasTypedLocation && !loading && matchedVenues.length > 0 && !selectedVenueId ? (
        <div className="p-3 !rounded-[10px] bg-white border border-indigo-200 text-slate-700 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            Tìm thấy sơ đồ khảo sát khớp: <strong>{matchedVenues[0].name}</strong> ({computeSeatStats(matchedVenues[0].seatMap).available} ghế khả dụng).
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectVenue(matchedVenues[0], cloneSeatMap(matchedVenues[0].seatMap))}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            Áp dụng sơ đồ này
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default EventSeatMapPicker;

