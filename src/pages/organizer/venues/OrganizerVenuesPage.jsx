import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { venueService } from '@/services/events/venueService';
import { eventService } from '@/services/events/eventService';
import SeatMapCanvas from '@/components/seatMap/SeatMapCanvas';
import {
  FIXTURE_TYPES,
  FIXTURE_TYPE_LABELS,
  LAYOUT_TYPES,
  LAYOUT_TYPE_LABELS,
  NUMBERING_MODES,
  NUMBERING_MODE_LABELS,
  SEAT_STATUSES,
  SEAT_TRAITS,
  STAGE_SHAPES,
  STAGE_SHAPE_LABELS,
  cloneSeatMap,
  computeSeatStats,
  generateSeatMap,
} from '@/lib/seatMap/simpleSeatMap';
import { loadCreateEventHandoffDraft } from '@/lib/seatMap/createEventDraftStorage';

const EDIT_TOOLS = [
  { id: 'AVAILABLE', label: 'Ghế thường', activeCls: 'bg-indigo-600 text-white border-indigo-600' },
  { id: 'WHEELCHAIR', label: 'Xe lăn', activeCls: 'bg-sky-600 text-white border-sky-600' },
  { id: 'RESTRICTED_VIEW', label: 'Khuất tầm nhìn', activeCls: 'bg-amber-600 text-white border-amber-600' },
  { id: 'BROKEN', label: 'Ghế hỏng', activeCls: 'bg-rose-600 text-white border-rose-600' },
  { id: 'BLOCKED', label: 'Khóa / BTC giữ', activeCls: 'bg-slate-700 text-white border-slate-700' },
  { id: 'DELETE', label: 'Xóa khuyết ghế', activeCls: 'bg-rose-800 text-white border-rose-800' },
];

const inputCls =
  'mt-1.5 w-full h-10 px-3 !rounded-[10px] border border-slate-200 bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 outline-none transition';

const compactInputCls =
  'mt-1.5 w-full h-9 px-3 !rounded-[10px] border border-slate-200 bg-white text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 outline-none transition';

const OrganizerVenuesPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromCreateEvent = searchParams.get('from') === 'create-event';

  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingBlueprint, setUploadingBlueprint] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '',
    city: '',
    address: '',
    capacity: 300,
    blueprintUrl: '',
  });

  const [layoutType, setLayoutType] = useState(LAYOUT_TYPES.AUDITORIUM);
  const [stageShape, setStageShape] = useState(STAGE_SHAPES.RECT);
  const [stageLabel, setStageLabel] = useState('SÂN KHẤU');
  const [rowsCount, setRowsCount] = useState(15);
  const [seatsPerRow, setSeatsPerRow] = useState(20);
  const [verticalAisles, setVerticalAisles] = useState('5, 15');
  const [horizontalWalkways, setHorizontalWalkways] = useState('8');
  const [numberingMode, setNumberingMode] = useState(NUMBERING_MODES.LTR);
  const [curveIntensity, setCurveIntensity] = useState(1);
  const [tableCount, setTableCount] = useState(12);
  const [seatsPerTable, setSeatsPerTable] = useState(8);
  const [blueprintOpacity, setBlueprintOpacity] = useState(0.28);
  const [activeTool, setActiveTool] = useState('BROKEN');
  const [activeLevelId, setActiveLevelId] = useState('F1');
  const [newFixtureType, setNewFixtureType] = useState(FIXTURE_TYPES.PILLAR);

  const [seatMap, setSeatMap] = useState(() =>
    generateSeatMap({
      layoutType: LAYOUT_TYPES.AUDITORIUM,
      stageShape: STAGE_SHAPES.RECT,
      rowsCount: 15,
      seatsPerRow: 20,
      verticalAisles: '5, 15',
      horizontalWalkways: '8',
      numberingMode: NUMBERING_MODES.LTR,
    })
  );

  const stats = useMemo(() => computeSeatStats(seatMap), [seatMap]);
  const levels = useMemo(
    () =>
      Array.isArray(seatMap?.levels) && seatMap.levels.length > 0
        ? seatMap.levels
        : [{ id: 'F1', name: 'Tầng 1' }],
    [seatMap?.levels]
  );

  const fetchVenues = async () => {
    try {
      setLoading(true);
      const res = await venueService.getVenues();
      setVenues(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setError('Không thể tải danh sách địa điểm. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVenues();
  }, []);

  useEffect(() => {
    if (!fromCreateEvent) return;
    const handoff = loadCreateEventHandoffDraft();
    const qName = searchParams.get('name') || handoff?.form?.venue || '';
    const qCity = searchParams.get('city') || handoff?.form?.city || '';
    const qAddr = searchParams.get('address') || handoff?.form?.address || '';
    const qCap = Number(handoff?.form?.maxAttendees) || 300;
    if (qName || qCity || qAddr) {
      setEditingId(null);
      setForm((prev) => ({
        ...prev,
        name: qName || prev.name,
        city: qCity || prev.city,
        address: qAddr || prev.address,
        capacity: qCap > 0 ? qCap : prev.capacity,
      }));
    }
  }, [fromCreateEvent, searchParams]);

  const startNewVenue = () => {
    setEditingId(null);
    setError('');
    setSuccessMsg('');
    setForm({ name: '', city: '', address: '', capacity: 300, blueprintUrl: '' });
    setLayoutType(LAYOUT_TYPES.AUDITORIUM);
    setStageShape(STAGE_SHAPES.RECT);
    setStageLabel('SÂN KHẤU');
    setRowsCount(15);
    setSeatsPerRow(20);
    setVerticalAisles('5, 15');
    setHorizontalWalkways('8');
    setNumberingMode(NUMBERING_MODES.LTR);
    setCurveIntensity(1);
    setTableCount(12);
    setSeatsPerTable(8);
    setActiveLevelId('F1');
    setSeatMap(
      generateSeatMap({
        layoutType: LAYOUT_TYPES.AUDITORIUM,
        stageShape: STAGE_SHAPES.RECT,
        rowsCount: 15,
        seatsPerRow: 20,
        verticalAisles: '5, 15',
        horizontalWalkways: '8',
      })
    );
  };

  const selectVenueToEdit = (v) => {
    setEditingId(v.id);
    setError('');
    setSuccessMsg('');
    setForm({
      name: v.name || '',
      city: v.city || '',
      address: v.address || '',
      capacity: v.capacity || 100,
      blueprintUrl: v.blueprintUrl || v.seatMap?.blueprintUrl || '',
    });
    if (v.seatMap && Array.isArray(v.seatMap.seats)) {
      const cloned = cloneSeatMap(v.seatMap);
      setSeatMap(cloned);
      setLayoutType(cloned.layoutType || LAYOUT_TYPES.AUDITORIUM);
      setStageShape(cloned.stageShape || STAGE_SHAPES.RECT);
      setStageLabel(cloned.stageLabel || 'SÂN KHẤU');
      setActiveLevelId(cloned.levels?.[0]?.id || 'F1');
      if (cloned.meta) {
        setRowsCount(cloned.meta.rowsCount || 15);
        setSeatsPerRow(cloned.meta.seatsPerRow || 20);
        setVerticalAisles(cloned.meta.verticalAisles ?? String(cloned.meta.aisleAfterCol || ''));
        setHorizontalWalkways(cloned.meta.horizontalWalkways || '');
        setNumberingMode(cloned.meta.numberingMode || NUMBERING_MODES.LTR);
        setCurveIntensity(cloned.meta.curveIntensity || 1);
        setTableCount(cloned.meta.tableCount || 12);
        setSeatsPerTable(cloned.meta.seatsPerTable || 8);
      }
    } else {
      startNewVenue();
      setEditingId(v.id);
      setForm({
        name: v.name || '',
        city: v.city || '',
        address: v.address || '',
        capacity: v.capacity || 100,
        blueprintUrl: v.blueprintUrl || '',
      });
    }
  };

  const handleGenerateLevel = () => {
    const activeLv = levels.find((l) => l.id === activeLevelId) || { id: 'F1', name: 'Tầng 1' };
    const otherSeats = (seatMap?.seats || []).filter((s) => (s.levelId || 'F1') !== activeLv.id);
    const otherTables = (seatMap?.tables || []).filter((t) => (t.levelId || 'F1') !== activeLv.id);
    const generated = generateSeatMap({
      layoutType,
      stageShape,
      rowsCount,
      seatsPerRow,
      verticalAisles,
      horizontalWalkways,
      numberingMode,
      curveIntensity,
      tableCount,
      seatsPerTable,
      stageLabel,
      blueprintUrl: form.blueprintUrl,
      levelId: activeLv.id,
      levelName: activeLv.name,
      existingLevels: levels,
      existingFixtures: seatMap?.fixtures || null,
      existingSeatsOtherLevels: otherSeats,
      existingTablesOtherLevels: otherTables,
    });
    setSeatMap(generated);
    setForm((prev) => ({ ...prev, capacity: computeSeatStats(generated).available }));
    setSuccessMsg(
      `Đã dựng sơ đồ cho ${activeLv.name}. Tổng khả dụng toàn địa điểm: ${computeSeatStats(generated).available} ghế.`
    );
  };

  const handleAddLevel = () => {
    const nextIdx = levels.length + 1;
    const newId = `F${nextIdx}`;
    const newName = `Tầng ${nextIdx} (Ban công)`;
    setSeatMap((prev) => {
      const next = cloneSeatMap(prev);
      next.levels = [...levels, { id: newId, name: newName }];
      return next;
    });
    setActiveLevelId(newId);
    setRowsCount(5);
    setSeatsPerRow(16);
    setSuccessMsg(`Đã thêm "${newName}". Nhập số hàng × ghế rồi bấm Dựng sơ đồ cho tầng này.`);
  };

  const handleAddFixture = () => {
    const labelMap = {
      [FIXTURE_TYPES.PILLAR]: 'CỘT',
      [FIXTURE_TYPES.FOH]: 'KỸ THUẬT (FOH)',
      [FIXTURE_TYPES.EXIT]: 'LỐI RA',
      [FIXTURE_TYPES.ENTRANCE]: 'CỬA VÀO',
    };
    const id = `fix-${Date.now().toString(36)}`;
    const f = {
      id,
      type: newFixtureType,
      label: labelMap[newFixtureType] || 'VẬT CẢN',
      levelId: activeLevelId,
      x: Math.round((seatMap?.width || 1000) / 2) - 45,
      y: Math.round((seatMap?.height || 680) / 2),
      width: newFixtureType === FIXTURE_TYPES.FOH ? 130 : 86,
      height: newFixtureType === FIXTURE_TYPES.FOH ? 38 : 28,
      radius: 18,
    };
    setSeatMap((prev) => {
      const next = cloneSeatMap(prev);
      next.fixtures = [...(next.fixtures || []), f];
      return next;
    });
  };

  const handleFixtureMove = (id, x, y) => {
    setSeatMap((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        fixtures: (prev.fixtures || []).map((f) => (f.id === id ? { ...f, x, y } : f)),
      };
    });
  };

  const handleFixtureDelete = (id) => {
    setSeatMap((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        fixtures: (prev.fixtures || []).filter((f) => f.id !== id),
      };
    });
  };

  const handleBlueprintUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingBlueprint(true);
      setError('');
      const res = await eventService.uploadEventMedia(file);
      const url = res?.data?.url || '';
      setForm((prev) => ({ ...prev, blueprintUrl: url }));
      setSeatMap((prev) => (prev ? { ...prev, blueprintUrl: url } : prev));
    } catch {
      setError('Không thể tải ảnh mặt bằng khảo sát lên. Vui lòng thử lại.');
    } finally {
      setUploadingBlueprint(false);
    }
  };

  const handleSeatClick = (seat) => {
    setSeatMap((prev) => {
      if (!prev) return prev;
      const next = cloneSeatMap(prev);
      if (activeTool === 'DELETE') {
        next.seats = next.seats.filter((s) => s.seatKey !== seat.seatKey);
        return next;
      }
      const target = next.seats.find((s) => s.seatKey === seat.seatKey);
      if (!target) return prev;
      if (activeTool === 'AVAILABLE') {
        target.status = SEAT_STATUSES.AVAILABLE;
        target.trait = SEAT_TRAITS.STANDARD;
      } else if (activeTool === 'WHEELCHAIR' || activeTool === 'RESTRICTED_VIEW') {
        target.status = SEAT_STATUSES.AVAILABLE;
        target.trait = target.trait === activeTool ? SEAT_TRAITS.STANDARD : activeTool;
      } else {
        target.status = target.status === activeTool ? SEAT_STATUSES.AVAILABLE : activeTool;
      }
      return next;
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!form.name.trim() || !form.city.trim() || !form.address.trim()) {
      setError('Vui lòng nhập đầy đủ Tên địa điểm, Thành phố và Địa chỉ chi tiết.');
      return;
    }
    if (!seatMap?.seats?.length || stats.available <= 0) {
      setError('Sơ đồ cần có ít nhất 1 ghế khả dụng.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      city: form.city.trim(),
      address: form.address.trim(),
      capacity: stats.available,
      blueprintUrl: form.blueprintUrl || null,
      seatMap: {
        ...seatMap,
        stageShape,
        stageLabel: stageLabel.trim() || 'SÂN KHẤU',
        blueprintUrl: form.blueprintUrl || '',
      },
    };

    try {
      setSaving(true);
      const res = editingId
        ? await venueService.updateVenue(editingId, payload)
        : await venueService.createVenue(payload);
      const saved = res?.data;
      await fetchVenues();
      if (saved?.id) setEditingId(saved.id);
      if (fromCreateEvent && saved?.id) {
        navigate(`/organizer/events/create?restoredVenueId=${encodeURIComponent(saved.id)}`);
        return;
      }
      setSuccessMsg(`Đã lưu địa điểm "${payload.name}" với ${stats.available} ghế khả dụng.`);
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể lưu địa điểm. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Xóa địa điểm này khỏi thư viện? Các sự kiện đã tạo trước đó vẫn giữ nguyên sơ đồ của chúng.')) {
      return;
    }
    try {
      await venueService.deleteVenue(id);
      if (editingId === id) startNewVenue();
      await fetchVenues();
    } catch {
      setError('Không thể xóa địa điểm.');
    }
  };

  const activeLevelObj = levels.find((l) => l.id === activeLevelId) || levels[0];
  const expectedBatchCount =
    layoutType === LAYOUT_TYPES.GALA ? tableCount * seatsPerTable : rowsCount * seatsPerRow;

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {fromCreateEvent && (
            <button
              type="button"
              onClick={() => navigate('/organizer/events/create?restoreDraft=1')}
              className="px-3 py-1.5 !rounded-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer mb-2"
            >
              Quay lại Tạo sự kiện
            </button>
          )}
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Địa điểm &amp; Sơ đồ ghế khảo sát
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Mỗi địa điểm gắn với 1 sơ đồ cố định theo khảo sát thực tế (mặt bằng, lối đi, đường luồng, đa tầng và vật cản).
          </p>
        </div>
        <button
          type="button"
          onClick={startNewVenue}
          className="h-10 px-4 !rounded-[10px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
        >
          Thêm địa điểm mới
        </button>
      </div>

      {fromCreateEvent && (
        <div className="px-4 py-3 !rounded-[10px] bg-indigo-50 border border-indigo-200/80 text-indigo-900 text-xs font-medium">
          Thông tin sự kiện bạn đang nhập đã được lưu tạm. Sau khi bấm <strong>Lưu địa điểm &amp; Sơ đồ</strong>, hệ thống sẽ tự quay lại đúng Bước 2 và gắn sơ đồ này.
        </div>
      )}

      {error && (
        <div className="px-4 py-3 !rounded-[10px] bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="px-4 py-3 !rounded-[10px] bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Saved Venues */}
        <div className="lg:col-span-4">
          <div className="bg-white !rounded-[14px] border border-slate-200/80 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Thư viện địa điểm</h2>
              <span className="text-xs font-semibold text-slate-400">{venues.length} địa điểm</span>
            </div>

            {loading ? (
              <p className="text-xs text-slate-400 py-8 text-center">Đang tải danh sách...</p>
            ) : venues.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Chưa có địa điểm nào. Nhập thông tin và dựng sơ đồ ở bên phải.
              </p>
            ) : (
              <div className="space-y-2 max-h-[760px] overflow-y-auto pr-1">
                {venues.map((v) => {
                  const s = computeSeatStats(v.seatMap);
                  const active = editingId === v.id;
                  return (
                    <div
                      key={v.id}
                      onClick={() => selectVenueToEdit(v)}
                      className={`p-3.5 !rounded-[10px] border transition cursor-pointer ${
                        active
                          ? 'border-indigo-600 bg-indigo-50/50'
                          : 'border-slate-200/80 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 truncate">{v.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            {v.address}, {v.city}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                              {s.total > 0 ? `${s.available}/${s.total} ghế` : `${v.capacity} chỗ`}
                            </span>
                            {v.seatMap?.layoutType && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                                {LAYOUT_TYPE_LABELS[v.seatMap.layoutType] || v.seatMap.layoutType}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(v.id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Xóa địa điểm"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Single Venue + Survey Form */}
        <form onSubmit={handleSave} className="lg:col-span-8 space-y-5">
          {/* Section 1: Venue Info */}
          <div className="bg-white !rounded-[14px] border border-slate-200/80 p-5 space-y-4 shadow-2xs">
            <h2 className="text-sm font-bold text-slate-900">1. Thông tin địa điểm</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Tên địa điểm tổ chức <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ví dụ: Hội trường B205 - ĐH Bách Khoa"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Thành phố / Tỉnh thành <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                  placeholder="Ví dụ: TP. Hồ Chí Minh"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">
                  Địa chỉ chi tiết <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Ví dụ: 268 Lý Thường Kiệt, Quận 10"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Section 2: Detailed Survey Parameters */}
          <div className="bg-white !rounded-[14px] border border-slate-200/80 p-5 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">
                2. Thông số khảo sát mặt bằng &amp; Sơ đồ ghế
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddLevel}
                  className="h-8 px-3 !rounded-[8px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
                >
                  Thêm Tầng / Ban công
                </button>
                <label className="inline-flex items-center h-8 px-3 !rounded-[8px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer">
                  <span>{uploadingBlueprint ? 'Đang tải...' : 'Ảnh mặt bằng'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleBlueprintUpload} />
                </label>
              </div>
            </div>

            {/* Clean 3-column parameters grid */}
            <div className="bg-slate-50/80 p-4 !rounded-[12px] border border-slate-200/80 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Kiểu mặt bằng thực tế</label>
                  <select
                    value={layoutType}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setLayoutType(nextType);
                      if (nextType === LAYOUT_TYPES.THEATER) setStageShape(STAGE_SHAPES.CURVED);
                    }}
                    className={compactInputCls}
                  >
                    {Object.entries(LAYOUT_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600">Hình dạng sân khấu</label>
                  <select
                    value={stageShape}
                    onChange={(e) => setStageShape(e.target.value)}
                    className={compactInputCls}
                  >
                    {Object.entries(STAGE_SHAPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600">Nhãn sân khấu / Bục giảng</label>
                  <input
                    type="text"
                    value={stageLabel}
                    onChange={(e) => setStageLabel(e.target.value)}
                    className={compactInputCls}
                  />
                </div>
              </div>

              {layoutType === LAYOUT_TYPES.GALA ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Số bàn tròn</label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={tableCount}
                      onChange={(e) => setTableCount(Number(e.target.value))}
                      className={compactInputCls}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Số ghế mỗi bàn</label>
                    <input
                      type="number"
                      min="2"
                      max="16"
                      value={seatsPerTable}
                      onChange={(e) => setSeatsPerTable(Number(e.target.value))}
                      className={compactInputCls}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateLevel}
                    className="h-9 px-4 !rounded-[10px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    Dựng {expectedBatchCount} ghế ({activeLevelObj?.name})
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Số hàng</label>
                      <input
                        type="number"
                        min="1"
                        max="40"
                        value={rowsCount}
                        onChange={(e) => setRowsCount(Number(e.target.value))}
                        className={compactInputCls}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Ghế mỗi hàng</label>
                      <input
                        type="number"
                        min="1"
                        max="40"
                        value={seatsPerRow}
                        onChange={(e) => setSeatsPerRow(Number(e.target.value))}
                        className={compactInputCls}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Lối đi dọc (sau cột)</label>
                      <input
                        type="text"
                        value={verticalAisles}
                        onChange={(e) => setVerticalAisles(e.target.value)}
                        placeholder="VD: 5, 15"
                        className={compactInputCls}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Đường luồng ngang</label>
                      <input
                        type="text"
                        value={horizontalWalkways}
                        onChange={(e) => setHorizontalWalkways(e.target.value)}
                        placeholder="VD: 8 (sau hàng)"
                        className={compactInputCls}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Quy tắc đánh số ghế</label>
                      <select
                        value={numberingMode}
                        onChange={(e) => setNumberingMode(e.target.value)}
                        className={compactInputCls}
                      >
                        {Object.entries(NUMBERING_MODE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>{label}</option>
                        ))}
                      </select>
                    </div>

                    {layoutType === LAYOUT_TYPES.THEATER ? (
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-slate-600">Độ cong dãy ghế</label>
                          <span className="text-xs font-bold text-indigo-600">{curveIntensity}x</span>
                        </div>
                        <div className="h-9 flex items-center">
                          <input
                            type="range"
                            min="0.3"
                            max="2"
                            step="0.1"
                            value={curveIntensity}
                            onChange={(e) => setCurveIntensity(Number(e.target.value))}
                            className="w-full accent-indigo-600 cursor-pointer"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="hidden sm:block" />
                    )}

                    <button
                      type="button"
                      onClick={handleGenerateLevel}
                      className="h-9 px-4 !rounded-[10px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      Dựng {expectedBatchCount} ghế ({activeLevelObj?.name})
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Fixtures bar (clean, no checkbox-like icon) */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 !rounded-[10px] border border-slate-200/80 bg-white text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-semibold text-slate-700">Vật cản / Tiện ích</span>
                <select
                  value={newFixtureType}
                  onChange={(e) => setNewFixtureType(e.target.value)}
                  className="h-8 px-2.5 !rounded-[8px] border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
                >
                  {Object.entries(FIXTURE_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddFixture}
                  className="h-8 px-3 !rounded-[8px] bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
                >
                  Đặt lên sơ đồ
                </button>
              </div>
              <span className="text-[11px] text-slate-400">
                Kéo thả để di chuyển · Double-click để xóa
              </span>
            </div>

            {form.blueprintUrl && (
              <div className="flex items-center gap-3 px-1 text-xs text-slate-600">
                <span className="font-medium">Độ mờ ảnh mặt bằng:</span>
                <input
                  type="range"
                  min="0"
                  max="0.8"
                  step="0.05"
                  value={blueprintOpacity}
                  onChange={(e) => setBlueprintOpacity(Number(e.target.value))}
                  className="w-36 accent-indigo-600 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => {
                    setForm((p) => ({ ...p, blueprintUrl: '' }));
                    setSeatMap((p) => (p ? { ...p, blueprintUrl: '' } : p));
                  }}
                  className="text-rose-600 font-semibold hover:underline cursor-pointer"
                >
                  Gỡ ảnh nền
                </button>
              </div>
            )}

            {/* Seat editing tools & concise stats */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {EDIT_TOOLS.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool.id)}
                    className={`h-8 px-3 !rounded-[8px] border text-xs font-semibold transition cursor-pointer ${
                      activeTool === tool.id
                        ? tool.activeCls
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tool.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700">
                  Khả dụng: {stats.available}/{stats.total}
                </span>
                {stats.wheelchair > 0 && (
                  <span className="px-2 py-1 rounded-lg bg-sky-50 text-sky-700">
                    Xe lăn: {stats.wheelchair}
                  </span>
                )}
                {stats.restrictedView > 0 && (
                  <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-700">
                    Khuất: {stats.restrictedView}
                  </span>
                )}
                {stats.broken > 0 && (
                  <span className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700">
                    Hỏng: {stats.broken}
                  </span>
                )}
                {stats.blocked > 0 && (
                  <span className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700">
                    Khóa: {stats.blocked}
                  </span>
                )}
              </div>
            </div>

            <SeatMapCanvas
              seatMap={seatMap}
              mode="edit"
              activeLevelId={activeLevelId}
              onLevelChange={setActiveLevelId}
              blueprintOpacity={blueprintOpacity}
              onSeatClick={handleSeatClick}
              onFixtureMove={handleFixtureMove}
              onFixtureDelete={handleFixtureDelete}
              className="h-[480px]"
            />

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="h-11 px-6 !rounded-[12px] bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm transition cursor-pointer"
              >
                {saving
                  ? 'Đang lưu...'
                  : fromCreateEvent
                  ? 'Lưu địa điểm & Quay lại Tạo sự kiện'
                  : editingId
                  ? 'Cập nhật địa điểm & Sơ đồ'
                  : 'Lưu địa điểm & Sơ đồ'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default OrganizerVenuesPage;
