import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Info,
  Loader2,
  RotateCcw,
  Sparkles,
  Video,
} from 'lucide-react';
import api from '@/lib/axios';
import { useAuth } from '@/stores/useAuth';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import { shouldShowCopilotEntry } from '@/components/ai/copilotEntry.js';
import {
  COPILOT_BRIEF_MAX_CHARS,
  buildCreateGenerationBody,
  createAiCopilotApi,
  isHttpAbortError,
  newIdempotencyKey,
} from '@/services/ai/aiCopilotApi.js';
import { mapAiError } from '@/services/ai/aiErrors.js';
import {
  AI_CREATE_TYPES,
  buildAiHandoffDraft,
  buildConstraintsForType,
  fillHeadcountFromBrief,
  buildCopilotPreview,
  countAiCreateUses,
  decodeGenerationIdsParam,
  dedupeDisplayMessages,
  encodeGenerationIdsParam,
  formatAssumption,
  formatCopilotWarning,
  formatMissingField,
  hydrateGenerationsFromIds,
  isVagueTimeAssumption,
  mergeWave1Form,
  planAiCreateWaves,
  readAiCreateSnapshot,
  writeAiCreateSnapshot,
} from '@/components/ai/copilot/copilotPreview.js';
import { isTerminalPollError } from '@/components/ai/copilot/copilotRequestState.js';
import {
  BANNER_IMAGE_PROMPT_MAX_CHARS,
  buildBannerBrief,
  buildBannerConstraints,
} from '@/components/ai/copilot/banner/bannerBrief.js';
import {
  AI_GENERATED_LABEL,
  bannerSelectionFromGeneration,
  extractBannerImages,
  mapBannerError,
} from '@/components/ai/copilot/banner/bannerState.js';
import { VN_TIMEZONE } from '@/lib/vnTime.js';

const ACTIVE_STATUSES = new Set(['QUEUED', 'RUNNING']);

const TYPE_META = [
  { type: 'EVENT_DRAFT', label: 'Thông tin sự kiện', desc: 'Tên sự kiện, mô tả, hạng mục và thông tin cơ bản' },
  { type: 'SCHEDULE', label: 'Lịch trình', desc: 'Các phiên và khung giờ diễn ra trong sự kiện' },
  { type: 'TIMELINE', label: 'Mốc chuẩn bị', desc: 'Các mốc công việc cần hoàn tất trước ngày diễn ra' },
  { type: 'CHECKLIST', label: 'Checklist', desc: 'Danh sách đầu việc chi tiết cho ban tổ chức' },
  { type: 'BANNER', label: 'Banner', desc: '4 phương án ảnh bìa sự kiện (chọn 1 ảnh)' },
];

const INVALID_REASON_LABELS = {
  END_BEFORE_OR_EQUAL_START: 'Thời gian kết thúc phải sau thời gian bắt đầu',
  DEADLINE_NOT_BEFORE_START: 'Hạn đăng ký phải trước thời gian bắt đầu',
  OUTSIDE_EVENT_WINDOW: 'Nằm ngoài khung giờ của sự kiện',
  INVALID_DATE: 'Định dạng ngày giờ không hợp lệ',
  MISSING_TITLE: 'Thiếu tiêu đề',
  TITLE_TOO_LONG: 'Tên sự kiện vượt quá 100 ký tự',
};

function formatIsoPreview(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('vi-VN', {
    timeZone: VN_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * AI-assisted event draft creation page at /organizer/events/create/ai.
 * Never saves to event-service; hands off the selected draft to /organizer/events/create.
 */
export default function AiCreateEventPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth() || {};

  const aiBuildEnabled = isAiBuildEnabled(import.meta.env);
  const { loading: capabilitiesLoading, states, pollingOptions } = useAiCapabilities();
  const copilotEnabled =
    aiBuildEnabled && shouldShowCopilotEntry(user?.role || 'ORGANIZER', states);

  const copilotApi = useMemo(
    () => createAiCopilotApi(api, { aiEnabled: aiBuildEnabled }),
    [aiBuildEnabled]
  );

  const initialSnapshotRef = useRef(undefined);
  if (initialSnapshotRef.current === undefined) {
    initialSnapshotRef.current = readAiCreateSnapshot(searchParams.get('g') || '');
  }
  const initialSnapshot = initialSnapshotRef.current;

  // Brief + optional structured inputs (3a)
  const [brief, setBrief] = useState(() => initialSnapshot?.brief || '');
  const [formInputs, setFormInputs] = useState(() => ({
    eventFormat: 'OFFLINE',
    onlinePlatform: 'ZOOM',
    venue: '',
    address: '',
    city: '',
    startDate: '',
    endDate: '',
    maxAttendees: '',
    ...(initialSnapshot?.formInputs || {}),
  }));
  const [bannerImagePrompt, setBannerImagePrompt] = useState(
    () => initialSnapshot?.bannerImagePrompt || ''
  );
  const [validationError, setValidationError] = useState('');

  // 5 checkboxes, all ON by default (3b)
  const [selectedTypes, setSelectedTypes] = useState(() => new Set(AI_CREATE_TYPES));

  // Per-type generation state: { generation, status, errorInfo }
  const [byType, setByType] = useState({});
  const [runningAll, setRunningAll] = useState(false);
  const [hydratingFromUrl, setHydratingFromUrl] = useState(false);

  // Item/field selections for preview (deselect support, 3d)
  const [deselectedFieldKeys, setDeselectedFieldKeys] = useState(
    () => new Set(initialSnapshot?.deselectedFieldKeys || [])
  );
  const [deselectedItemsByType, setDeselectedItemsByType] = useState(() => ({
    SCHEDULE: new Set(initialSnapshot?.deselectedItemsByType?.SCHEDULE || []),
    TIMELINE: new Set(initialSnapshot?.deselectedItemsByType?.TIMELINE || []),
    CHECKLIST: new Set(initialSnapshot?.deselectedItemsByType?.CHECKLIST || []),
  }));

  // Banner fetched images (pick 1 of 4)
  const [bannerImages, setBannerImages] = useState([]);
  const [bannerImagesLoading, setBannerImagesLoading] = useState(false);
  const [bannerImagesError, setBannerImagesError] = useState('');
  const [selectedBannerImageId, setSelectedBannerImageId] = useState(
    () => searchParams.get('b') || initialSnapshot?.selectedBannerImageId || ''
  );

  const objectUrlsRef = useRef([]);
  const mountedRef = useRef(true);
  const genIdsByTypeRef = useRef({});
  const hydratedUrlKeyRef = useRef('');
  const ownUrlKeysRef = useRef(new Set());
  const pollTokenByTypeRef = useRef({});
  const pollingOptionsRef = useRef(pollingOptions);
  const urlBRef = useRef(searchParams.get('b') || '');

  useEffect(() => {
    pollingOptionsRef.current = pollingOptions;
  }, [pollingOptions]);

  const urlG = searchParams.get('g') || '';
  const urlB = searchParams.get('b') || '';
  useEffect(() => {
    urlBRef.current = urlB || initialSnapshot?.selectedBannerImageId || '';
  }, [urlB, initialSnapshot]);

  // Keep the localStorage snapshot (24 h, shared across tabs) in sync with ?g= so reload preserves user inputs & deselections
  useEffect(() => {
    if (!urlG) return;
    writeAiCreateSnapshot(urlG, {
      brief,
      formInputs,
      bannerImagePrompt,
      deselectedFieldKeys,
      deselectedItemsByType,
      selectedBannerImageId,
    });
  }, [
    urlG,
    brief,
    formInputs,
    bannerImagePrompt,
    deselectedFieldKeys,
    deselectedItemsByType,
    selectedBannerImageId,
  ]);

  const revokeBannerUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      revokeBannerUrls();
    };
  }, [revokeBannerUrls]);

  const syncUrlParams = useCallback(
    (nextBannerId) => {
      const ids = AI_CREATE_TYPES.map((t) => genIdsByTypeRef.current[t]).filter(Boolean);
      const encoded = encodeGenerationIdsParam(ids);
      if (encoded) {
        ownUrlKeysRef.current.add(encoded);
      }
      const nextParams = new URLSearchParams();
      if (encoded) nextParams.set('g', encoded);
      if (nextBannerId) nextParams.set('b', nextBannerId);
      setSearchParams(nextParams, { replace: true });
    },
    [setSearchParams]
  );

  const fetchBannerBlobs = useCallback(
    async (bannerGen, preferredImageId = '') => {
      if (!bannerGen || bannerGen.status !== 'SUCCEEDED' || !bannerGen.id) return;
      const extracted = extractBannerImages(bannerGen);
      const metas = extracted.images.slice(0, 4);
      if (metas.length === 0) {
        setBannerImages([]);
        const err = mapBannerError(bannerGen);
        if (err) setBannerImagesError(err.message);
        return;
      }

      setBannerImagesLoading(true);
      setBannerImagesError('');
      revokeBannerUrls();

      const results = await Promise.allSettled(
        metas.map(async (meta) => {
          const blob = await copilotApi.fetchGenerationImage(meta.url);
          const url = URL.createObjectURL(blob);
          objectUrlsRef.current.push(url);
          return { ...meta, blob, objectUrl: url };
        })
      );

      if (!mountedRef.current) return;
      const loaded = results
        .filter((r) => r.status === 'fulfilled' && r.value?.blob)
        .map((r) => r.value);

      setBannerImages(loaded);
      setBannerImagesLoading(false);

      if (loaded.length === 0) {
        setBannerImagesError('Không thể tải ảnh banner. Bạn có thể bấm Tạo lại.');
      } else {
        const chosenId =
          loaded.find((img) => img.imageId === preferredImageId)?.imageId || loaded[0].imageId;
        setSelectedBannerImageId(chosenId);
      }
    },
    [copilotApi, revokeBannerUrls]
  );

  const pollUntilTerminal = useCallback(
    async (genId, type) => {
      const token = (pollTokenByTypeRef.current[type] || 0) + 1;
      pollTokenByTypeRef.current[type] = token;
      const isCurrentPoll = () =>
        mountedRef.current && pollTokenByTypeRef.current[type] === token;

      const initialMs = pollingOptionsRef.current?.initialMs || 2000;
      const maxMs = pollingOptionsRef.current?.maxMs || 10000;
      let delay = initialMs;

      while (isCurrentPoll()) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (!isCurrentPoll()) return null;

        try {
          const updated = await copilotApi.getGeneration(genId);
          if (!isCurrentPoll()) return null;
          if (!updated) {
            delay = Math.min(maxMs, Math.round(delay * 1.5));
            continue;
          }

          setByType((prev) => ({
            ...prev,
            [type]: {
              generation: updated,
              status: updated.status,
              errorInfo:
                updated.status === 'FAILED' || updated.status === 'EXPIRED'
                  ? type === 'BANNER'
                    ? mapBannerError(updated)
                    : mapAiError(updated.errorCode || 'AI_INTERNAL_ERROR')
                  : null,
            },
          }));

          if (!ACTIVE_STATUSES.has(updated.status)) {
            if (type === 'BANNER' && updated.status === 'SUCCEEDED') {
              await fetchBannerBlobs(updated);
            }
            return updated;
          }
          delay = Math.min(maxMs, Math.round(delay * 1.5));
        } catch (err) {
          if (!isCurrentPoll() || isHttpAbortError(err)) return null;
          const mappedAi = mapAiError(err);
          if (isTerminalPollError(mappedAi)) {
            const mapped = type === 'BANNER' ? mapBannerError(err) : mappedAi;
            setByType((prev) => ({
              ...prev,
              [type]: {
                ...(prev[type] || {}),
                status: 'FAILED',
                errorInfo: mapped,
              },
            }));
            return null;
          }
          delay = Math.min(maxMs, Math.round(delay * 1.5));
        }
      }
      return null;
    },
    [copilotApi, fetchBannerBlobs]
  );

  // Reload hydration: GET existing generations from ?g=<ids> without spending quota (3f)
  useEffect(() => {
    const ids = decodeGenerationIdsParam(urlG);
    if (
      ids.length === 0 ||
      hydratedUrlKeyRef.current === urlG ||
      ownUrlKeysRef.current.has(urlG)
    ) {
      return undefined;
    }
    let cancelled = false;

    const loadFromUrl = async () => {
      setHydratingFromUrl(true);
      const generationsByType = await hydrateGenerationsFromIds({
        ids,
        fetchGeneration: (id) => copilotApi.getGeneration(id),
        isCancelled: () => cancelled || !mountedRef.current,
      });
      if (!generationsByType) return;

      hydratedUrlKeyRef.current = urlG;
      const nextState = {};
      const activeToPoll = [];
      let succeededBanner = null;

      for (const gen of Object.values(generationsByType)) {
        if (gen.id) genIdsByTypeRef.current[gen.type] = gen.id;
        nextState[gen.type] = {
          generation: gen,
          status: gen.status,
          errorInfo:
            gen.status === 'FAILED' || gen.status === 'EXPIRED'
              ? gen.type === 'BANNER'
                ? mapBannerError(gen)
                : mapAiError(gen.errorCode || 'AI_INTERNAL_ERROR')
              : null,
        };
        if (ACTIVE_STATUSES.has(gen.status) && gen.id) {
          activeToPoll.push(gen);
        } else if (gen.type === 'BANNER' && gen.status === 'SUCCEEDED') {
          succeededBanner = gen;
        }
      }

      setByType((prev) => ({ ...prev, ...nextState }));
      setHydratingFromUrl(false);

      if (succeededBanner) {
        fetchBannerBlobs(succeededBanner, urlBRef.current);
      }
      for (const active of activeToPoll) {
        pollUntilTerminal(active.id, active.type);
      }
    };

    loadFromUrl();
    return () => {
      cancelled = true;
    };
  }, [urlG, copilotApi, fetchBannerBlobs, pollUntilTerminal]);

  const runSingleType = useCallback(
    async (type, effectiveForm) => {
      setByType((prev) => ({
        ...prev,
        [type]: {
          ...(prev[type] || {}),
          status: 'SUBMITTING',
          errorInfo: null,
        },
      }));

      try {
        let body;
        if (type === 'BANNER') {
          const bannerForm = effectiveForm?.title?.trim()
            ? effectiveForm
            : { ...effectiveForm, title: brief.trim().slice(0, 100) || 'Sự kiện' };
          const bannerBriefText = buildBannerBrief(bannerForm, bannerImagePrompt);
          const bannerConstraints = buildBannerConstraints(bannerForm);
          body = buildCreateGenerationBody({
            type: 'BANNER',
            brief: bannerBriefText,
            locale: 'vi-VN',
            timezone: VN_TIMEZONE,
            constraints: bannerConstraints,
          });
        } else {
          const constraints = buildConstraintsForType(
            type,
            fillHeadcountFromBrief(effectiveForm, brief),
            []
          );
          body = buildCreateGenerationBody({
            type,
            brief: brief.trim(),
            locale: 'vi-VN',
            timezone: VN_TIMEZONE,
            constraints,
          });
        }

        const created = await copilotApi.createGeneration(
          body,
          newIdempotencyKey(`aicreate-${type.toLowerCase()}`)
        );
        if (!mountedRef.current) return null;

        const nextEntry = {
          generation: created,
          status: created.status,
          errorInfo:
            created.status === 'FAILED' || created.status === 'EXPIRED'
              ? type === 'BANNER'
                ? mapBannerError(created)
                : mapAiError(created.errorCode || 'AI_INTERNAL_ERROR')
              : null,
        };
        if (created?.id) {
          genIdsByTypeRef.current[type] = created.id;
        }
        setByType((prev) => ({ ...prev, [type]: nextEntry }));
        syncUrlParams(type === 'BANNER' ? '' : selectedBannerImageId);

        if (ACTIVE_STATUSES.has(created.status) && created.id) {
          return await pollUntilTerminal(created.id, type);
        }
        if (type === 'BANNER' && created.status === 'SUCCEEDED') {
          await fetchBannerBlobs(created);
        }
        return created;
      } catch (err) {
        if (!mountedRef.current) return null;
        const mapped = type === 'BANNER' ? mapBannerError(err) : mapAiError(err);
        setByType((prev) => ({
          ...prev,
          [type]: {
            ...(prev[type] || {}),
            status: 'FAILED',
            errorInfo: mapped,
          },
        }));
        return null;
      }
    },
    [
      brief,
      bannerImagePrompt,
      copilotApi,
      pollUntilTerminal,
      fetchBannerBlobs,
      syncUrlParams,
      selectedBannerImageId,
    ]
  );

  const handleGenerateAll = async (e) => {
    e.preventDefault();
    const trimmed = brief.trim();
    if (!trimmed || brief.length > COPILOT_BRIEF_MAX_CHARS) {
      setValidationError(
        `Vui lòng nhập mô tả yêu cầu từ 1 đến ${COPILOT_BRIEF_MAX_CHARS.toLocaleString('vi-VN')} ký tự.`
      );
      return;
    }
    if (selectedTypes.size === 0) {
      setValidationError('Vui lòng chọn ít nhất một loại nội dung muốn tạo.');
      return;
    }

    setValidationError('');
    setRunningAll(true);
    setDeselectedFieldKeys(new Set());
    setDeselectedItemsByType({
      SCHEDULE: new Set(),
      TIMELINE: new Set(),
      CHECKLIST: new Set(),
    });

    try {
      const waves = planAiCreateWaves(Array.from(selectedTypes));
      let mergedForm = { ...formInputs };

      for (const waveObj of waves) {
        if (!mountedRef.current) break;
        const results = await Promise.all(
          waveObj.types.map((type) => runSingleType(type, mergedForm))
        );
        if (waveObj.wave === 1) {
          const draftIdx = waveObj.types.indexOf('EVENT_DRAFT');
          if (draftIdx !== -1 && results[draftIdx]) {
            mergedForm = mergeWave1Form(mergedForm, results[draftIdx]);
          }
        }
      }
    } finally {
      if (mountedRef.current) setRunningAll(false);
    }
  };

  const handleRetryType = async (type) => {
    const mergedForm = mergeWave1Form(formInputs, byType.EVENT_DRAFT?.generation);
    await runSingleType(type, mergedForm);
  };

  const toggleTypeCheckbox = (type) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const togglePreviewField = (key) => {
    setDeselectedFieldKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const togglePreviewItem = (type, clientItemId) => {
    setDeselectedItemsByType((prev) => {
      const nextSet = new Set(prev[type] || []);
      if (nextSet.has(clientItemId)) nextSet.delete(clientItemId);
      else nextSet.add(clientItemId);
      return { ...prev, [type]: nextSet };
    });
  };

  const mergedFormForPreview = useMemo(
    () => mergeWave1Form(formInputs, byType.EVENT_DRAFT?.generation),
    [formInputs, byType.EVENT_DRAFT?.generation]
  );

  const previews = useMemo(() => {
    const out = {};
    for (const type of ['EVENT_DRAFT', 'SCHEDULE', 'TIMELINE', 'CHECKLIST']) {
      const gen = byType[type]?.generation;
      if (gen && gen.status === 'SUCCEEDED' && gen.artifact) {
        out[type] = buildCopilotPreview(gen, { form: mergedFormForPreview });
      }
    }
    return out;
  }, [byType, mergedFormForPreview]);

  const usesCount = useMemo(
    () => countAiCreateUses(Array.from(selectedTypes)),
    [selectedTypes]
  );

  const hasAnySucceeded = useMemo(
    () =>
      AI_CREATE_TYPES.some((t) => byType[t]?.generation?.status === 'SUCCEEDED') ||
      bannerImages.length > 0,
    [byType, bannerImages]
  );

  const handleUseDraft = () => {
    const generationsByType = {};
    for (const type of AI_CREATE_TYPES) {
      if (byType[type]?.generation) {
        generationsByType[type] = byType[type].generation;
      }
    }

    const draftPreview = previews.EVENT_DRAFT;
    const selectedFieldKeys = draftPreview
      ? draftPreview.fields
          .filter((f) => f.valid && !deselectedFieldKeys.has(f.key))
          .map((f) => f.key)
      : undefined;

    const selectedItemIdsByType = {};
    for (const listType of ['SCHEDULE', 'TIMELINE', 'CHECKLIST']) {
      const p = previews[listType];
      if (p) {
        const excluded = deselectedItemsByType[listType] || new Set();
        selectedItemIdsByType[listType] = p.items
          .filter((it) => it.valid && !excluded.has(it.clientItemId))
          .map((it) => it.clientItemId);
      }
    }

    let chosenBanner = null;
    const selectedImg = bannerImages.find((img) => img.imageId === selectedBannerImageId);
    if (selectedImg?.blob && byType.BANNER?.generation) {
      chosenBanner = bannerSelectionFromGeneration(byType.BANNER.generation, selectedImg);
    }

    const aiDraft = buildAiHandoffDraft({
      baseForm: formInputs,
      generationsByType,
      selectedFieldKeys,
      selectedItemIdsByType,
      chosenBanner,
      brief,
    });

    const ids = AI_CREATE_TYPES.map((t) => byType[t]?.generation?.id).filter(Boolean);
    const params = new URLSearchParams();
    const encoded = encodeGenerationIdsParam(ids);
    if (encoded) {
      params.set('g', encoded);
      writeAiCreateSnapshot(encoded, {
        brief,
        formInputs,
        bannerImagePrompt,
        deselectedFieldKeys,
        deselectedItemsByType,
        selectedBannerImageId,
      });
    }
    if (selectedBannerImageId) params.set('b', selectedBannerImageId);
    const query = params.toString();

    navigate(`/organizer/events/create${query ? `?${query}` : ''}`, {
      state: { aiDraft },
    });
  };

  if (!aiBuildEnabled || (!capabilitiesLoading && !copilotEnabled)) {
    return <Navigate to="/organizer/events/create" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => navigate('/organizer/events')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600 transition cursor-pointer mb-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại Danh sách Sự kiện</span>
            </button>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-indigo-600" />
              <span>Tạo bản nháp sự kiện bằng AI</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              AI tạo đề xuất theo từng phần để bạn xem trước và chọn lọc. Hệ thống không tự lưu hay xuất bản.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/organizer/events/create')}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer"
          >
            Chuyển sang tạo thủ công
          </button>
        </div>

        {hydratingFromUrl && (
          <div className="px-4 py-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>Đang tải lại các đề xuất AI đã tạo...</span>
          </div>
        )}

        {/* Input Form (3a + 3b) */}
        <form
          onSubmit={handleGenerateAll}
          className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-5"
        >
          {/* Brief */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="ai-create-brief" className="font-bold text-slate-800">
                Mô tả ý tưởng sự kiện <span className="text-rose-500">*</span>
              </label>
              <span className="font-mono text-[11px] text-slate-400">
                {brief.length}/{COPILOT_BRIEF_MAX_CHARS}
              </span>
            </div>
            <textarea
              id="ai-create-brief"
              rows={3}
              maxLength={COPILOT_BRIEF_MAX_CHARS}
              value={brief}
              disabled={runningAll}
              onChange={(e) => {
                setBrief(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="Ví dụ: Tổ chức workshop thực hành AI cho 80 sinh viên thiết kế tại TP.HCM, kéo dài 1 buổi sáng gồm 3 phiên thực hành..."
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-sm text-slate-800 placeholder-slate-400 resize-y disabled:bg-slate-50"
            />
          </div>

          {/* Optional structured constraints */}
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <p className="text-xs font-bold text-slate-700">
              Thông tin đã biết (tuỳ chọn — giúp AI bám sát thực tế)
            </p>

            {/* Dates */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="ai-start-date" className="block text-xs font-semibold text-slate-600">
                    Thời gian bắt đầu
                  </label>
                  <input
                    id="ai-start-date"
                    type="datetime-local"
                    disabled={runningAll}
                    value={formInputs.startDate}
                    onChange={(e) => setFormInputs((p) => ({ ...p, startDate: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:border-indigo-500 outline-none disabled:bg-slate-50"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ai-end-date" className="block text-xs font-semibold text-slate-600">
                    Thời gian kết thúc
                  </label>
                  <input
                    id="ai-end-date"
                    type="datetime-local"
                    disabled={runningAll}
                    value={formInputs.endDate}
                    onChange={(e) => setFormInputs((p) => ({ ...p, endDate: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:border-indigo-500 outline-none disabled:bg-slate-50"
                  />
                </div>
              </div>
              <p className="text-[11px] text-amber-700 font-medium">
                Lưu ý: Nếu chưa nhập ngày giờ, AI sẽ không thể xếp lịch trình và mốc chuẩn bị vào ngày cụ thể.
              </p>
            </div>

            {/* Format + Max Attendees */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="block text-xs font-semibold text-slate-600">Hình thức</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'OFFLINE', label: 'Trực tiếp' },
                    { value: 'ONLINE', label: 'Trực tuyến' },
                  ].map(({ value, label }) => {
                    const active = formInputs.eventFormat === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        disabled={runningAll}
                        onClick={() => setFormInputs((p) => ({ ...p, eventFormat: value }))}
                        className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {value === 'ONLINE' ? (
                          <Video className="w-3.5 h-3.5" />
                        ) : (
                          <Building2 className="w-3.5 h-3.5" />
                        )}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="ai-max-attendees" className="block text-xs font-semibold text-slate-600">
                  Số người tham gia tối đa
                </label>
                <input
                  id="ai-max-attendees"
                  type="number"
                  min="1"
                  disabled={runningAll}
                  value={formInputs.maxAttendees}
                  onChange={(e) => setFormInputs((p) => ({ ...p, maxAttendees: e.target.value }))}
                  placeholder="Ví dụ: 100"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:border-indigo-500 outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            {/* Offline venue/address/city OR Online platform */}
            {formInputs.eventFormat === 'OFFLINE' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  disabled={runningAll}
                  value={formInputs.venue}
                  onChange={(e) => setFormInputs((p) => ({ ...p, venue: e.target.value }))}
                  placeholder="Tên địa điểm (tuỳ chọn)"
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:border-indigo-500 outline-none disabled:bg-slate-50"
                />
                <input
                  type="text"
                  disabled={runningAll}
                  value={formInputs.address}
                  onChange={(e) => setFormInputs((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Địa chỉ (tuỳ chọn)"
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:border-indigo-500 outline-none disabled:bg-slate-50"
                />
                <input
                  type="text"
                  disabled={runningAll}
                  value={formInputs.city}
                  onChange={(e) => setFormInputs((p) => ({ ...p, city: e.target.value }))}
                  placeholder="Thành phố (tuỳ chọn)"
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:border-indigo-500 outline-none disabled:bg-slate-50"
                />
              </div>
            ) : (
              <div className="max-w-xs">
                <select
                  disabled={runningAll}
                  value={formInputs.onlinePlatform}
                  onChange={(e) => setFormInputs((p) => ({ ...p, onlinePlatform: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:border-indigo-500 outline-none"
                >
                  <option value="ZOOM">Zoom Meetings</option>
                  <option value="GOOGLE_MEET">Google Meet</option>
                  <option value="TEAMS">Microsoft Teams</option>
                </select>
              </div>
            )}
          </div>

          {/* 5 Checkboxes + Daily Quota Uses Counter (3b) */}
          <div className="space-y-3 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">Phần nội dung muốn AI tạo</span>
              <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100">
                Sẽ dùng: {usesCount.textUses}/{usesCount.textDailyLimit} lượt văn bản/ngày ·{' '}
                {usesCount.bannerUses}/{usesCount.bannerDailyLimit} lượt banner/ngày
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {TYPE_META.map(({ type, label, desc }) => {
                const checked = selectedTypes.has(type);
                return (
                  <label
                    key={type}
                    className={`flex items-start gap-2.5 p-3 rounded-2xl border transition cursor-pointer ${
                      checked
                        ? 'border-indigo-300 bg-indigo-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={runningAll}
                      onChange={() => toggleTypeCheckbox(type)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900">{label}</span>
                      <span className="block text-[11px] text-slate-500 leading-snug">{desc}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Optional Banner Image Prompt (3e) */}
          {selectedTypes.has('BANNER') && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="ai-banner-prompt" className="font-bold text-slate-700">
                  Mô tả hình ảnh mong muốn (tuỳ chọn cho Banner)
                </label>
                <span className="font-mono text-[11px] text-slate-400">
                  {bannerImagePrompt.length}/{BANNER_IMAGE_PROMPT_MAX_CHARS}
                </span>
              </div>
              <textarea
                id="ai-banner-prompt"
                rows={2}
                maxLength={BANNER_IMAGE_PROMPT_MAX_CHARS}
                disabled={runningAll}
                value={bannerImagePrompt}
                onChange={(e) => setBannerImagePrompt(e.target.value)}
                placeholder="Ví dụ: Phong cách tối giản, tông màu xanh dương đậm và ánh sáng neon hiện đại..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-500 outline-none resize-none disabled:bg-slate-50"
              />
            </div>
          )}

          {validationError && (
            <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-500">
              Chạy tuần tự từng đợt (tối đa 2 yêu cầu văn bản song song), có thể tải lại trang mà không tốn lượt.
            </span>
            <button
              type="submit"
              disabled={runningAll || !brief.trim() || selectedTypes.size === 0}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
            >
              {runningAll ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tạo bản nháp...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Tạo bản nháp AI</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Per-Type Previews (3d) */}
        <div className="space-y-4">
          {TYPE_META.map(({ type, label }) => {
            const entry = byType[type];
            if (!entry) return null;

            const isBusy = entry.status === 'SUBMITTING' || ACTIVE_STATUSES.has(entry.status);
            const isFailed = entry.status === 'FAILED' || entry.status === 'EXPIRED';
            const preview = previews[type];

            const missingList = preview
              ? dedupeDisplayMessages(
                  preview.missingFields.map((f) => formatMissingField(f, preview.items)),
                  { mergeQualifiedPrefix: true }
                )
              : [];
            const rawAssumptions = preview ? preview.assumptions : [];
            const hasNoDate = !mergedFormForPreview.startDate;
            const hasVagueTime = hasNoDate && rawAssumptions.some((a) => isVagueTimeAssumption(a));
            const assumptionsList = dedupeDisplayMessages(
              rawAssumptions
                .filter((a) => !(hasNoDate && isVagueTimeAssumption(a)))
                .map((a) => formatAssumption(a))
            );
            const warningsList = preview
              ? dedupeDisplayMessages(
                  preview.warnings.map((w) => formatCopilotWarning(w, preview.items))
                )
              : [];

            return (
              <section
                key={type}
                className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-black text-slate-900">{label}</h2>
                    {isBusy && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Đang tạo...
                      </span>
                    )}
                    {entry.status === 'SUCCEEDED' && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Hoàn tất
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {type === 'BANNER' && !isBusy && (
                      <button
                        type="button"
                        onClick={() => handleRetryType('BANNER')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Tạo lại (tốn 1 lượt banner)</span>
                      </button>
                    )}
                    {isFailed && type !== 'BANNER' && (
                      <button
                        type="button"
                        onClick={() => handleRetryType(type)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Thử lại</span>
                      </button>
                    )}
                  </div>
                </div>

                {isFailed && (
                  <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {entry.errorInfo?.userMessage ||
                        entry.errorInfo?.message ||
                        'Không thể tạo phần nội dung này. Bạn có thể bấm Thử lại.'}
                    </span>
                  </div>
                )}

                {/* EVENT_DRAFT scalar fields */}
                {type === 'EVENT_DRAFT' && preview && preview.fields.length > 0 && (
                  <div className="space-y-2">
                    {preview.fields.map((field) => {
                      const checked = field.valid && !deselectedFieldKeys.has(field.key);
                      return (
                        <label
                          key={field.key}
                          className={`flex items-start gap-3 p-3 rounded-2xl border transition ${
                            !field.valid
                              ? 'bg-rose-50/70 border-rose-200 cursor-not-allowed'
                              : checked
                              ? 'bg-indigo-50/30 border-indigo-200 cursor-pointer'
                              : 'bg-white border-slate-200 cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!field.valid}
                            checked={checked}
                            onChange={() => togglePreviewField(field.key)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">{field.label}</span>
                              {!field.valid && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                                  {INVALID_REASON_LABELS[field.invalidReason] || 'Không hợp lệ'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-700 whitespace-pre-wrap break-words">
                              {field.displayValue}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* SCHEDULE / TIMELINE / CHECKLIST items */}
                {preview && preview.items.length > 0 && (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {preview.items.map((itemEntry) => {
                      const excluded = deselectedItemsByType[type] || new Set();
                      const checked = itemEntry.valid && !excluded.has(itemEntry.clientItemId);
                      const hasOverlap = itemEntry.warnings.includes('SCHEDULE_OVERLAP');
                      const it = itemEntry.item;

                      return (
                        <label
                          key={itemEntry.clientItemId}
                          className={`flex items-start gap-3 p-3 rounded-2xl border transition ${
                            !itemEntry.valid
                              ? 'bg-rose-50/70 border-rose-200 cursor-not-allowed'
                              : hasOverlap
                              ? 'bg-amber-50/50 border-amber-300 cursor-pointer'
                              : checked
                              ? 'bg-indigo-50/30 border-indigo-200 cursor-pointer'
                              : 'bg-white border-slate-200 cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!itemEntry.valid}
                            checked={checked}
                            onChange={() => togglePreviewItem(type, itemEntry.clientItemId)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">{it.title}</span>
                              {!itemEntry.valid && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                                  {INVALID_REASON_LABELS[itemEntry.invalidReason] || 'Không hợp lệ'}
                                </span>
                              )}
                              {itemEntry.valid && hasOverlap && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                  <AlertTriangle className="w-3 h-3" />
                                  Trùng khung giờ
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                              {it.startTime && (
                                <span>
                                  Thời gian: {formatIsoPreview(it.startTime)}
                                  {it.endTime ? ` - ${formatIsoPreview(it.endTime)}` : ''}
                                </span>
                              )}
                              {it.dueAt && <span>Hạn: {formatIsoPreview(it.dueAt)}</span>}
                              {it.category && <span>Nhóm: {it.category}</span>}
                              {it.assigneeSuggestion && <span>Phụ trách: {it.assigneeSuggestion}</span>}
                              {it.speaker && <span>Diễn giả: {it.speaker}</span>}
                              {it.location && <span>Khu vực: {it.location}</span>}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Auxiliary box for missingFields / assumptions / warnings / vague-time hint */}
                {preview &&
                  (missingList.length > 0 ||
                    assumptionsList.length > 0 ||
                    warningsList.length > 0 ||
                    hasVagueTime) && (
                    <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2 text-xs">
                      {hasVagueTime && (
                        <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Chọn ngày ở bước 2 khi chuyển sang biểu mẫu sự kiện.</span>
                        </p>
                      )}
                      {missingList.length > 0 && (
                        <div>
                          <p className="font-bold text-amber-900">Thông tin còn thiếu:</p>
                          <ul className="list-disc list-inside text-amber-800">
                            {missingList.map((m, idx) => (
                              <li key={idx}>{m}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {assumptionsList.length > 0 && (
                        <div>
                          <p className="font-bold text-amber-900">Giả định của AI:</p>
                          <ul className="list-disc list-inside text-amber-800">
                            {assumptionsList.map((a, idx) => (
                              <li key={idx}>{a}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {warningsList.length > 0 && (
                        <div>
                          <p className="font-bold text-amber-900">Cảnh báo:</p>
                          <ul className="list-disc list-inside text-amber-800">
                            {warningsList.map((w, idx) => (
                              <li key={idx}>{w}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                {/* BANNER 1-of-4 picker */}
                {type === 'BANNER' && entry.status === 'SUCCEEDED' && (
                  <div className="space-y-3">
                    {bannerImagesLoading && (
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                        <span>Đang tải các phương án banner...</span>
                      </div>
                    )}
                    {bannerImagesError && (
                      <p className="text-xs font-semibold text-amber-700">{bannerImagesError}</p>
                    )}
                    {bannerImages.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {bannerImages.map((img, idx) => {
                          const isSelected = img.imageId === selectedBannerImageId;
                          return (
                            <button
                              key={img.imageId}
                              type="button"
                              onClick={() => {
                                setSelectedBannerImageId(img.imageId);
                                syncUrlParams(img.imageId);
                              }}
                              className={`relative rounded-2xl overflow-hidden border-2 transition cursor-pointer text-left ${
                                isSelected
                                  ? 'border-indigo-600 ring-4 ring-indigo-500/20'
                                  : 'border-slate-200 hover:border-indigo-300'
                              }`}
                            >
                              <img
                                src={img.objectUrl}
                                alt={`Banner phương án ${idx + 1}`}
                                className="w-full aspect-video object-cover"
                              />
                              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/75 text-white">
                                {AI_GENERATED_LABEL} #{idx + 1}
                              </span>
                              {isSelected && (
                                <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-600 text-white shadow">
                                  <Check className="w-3 h-3" />
                                  Đã chọn
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {!bannerImagesLoading && bannerImages.length === 0 && !bannerImagesError && (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <ImageIcon className="w-4 h-4" />
                        <span>Chưa có ảnh banner nào khả dụng.</span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Sticky Handoff Bar (3g) */}
        {hasAnySucceeded && (
          <div className="sticky bottom-4 z-20 bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-indigo-200 shadow-lg flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-600">
              Bản nháp sẽ được chuyển sang biểu mẫu sự kiện để bạn kiểm tra, điền phần còn thiếu và lưu.
            </p>
            <button
              type="button"
              disabled={runningAll}
              onClick={handleUseDraft}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              <span>Dùng bản nháp này</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
