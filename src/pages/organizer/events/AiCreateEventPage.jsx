import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Info,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import api from '@/lib/axios';
import BannerBackground from '@/components/ai/copilot/banner/BannerBackground.jsx';
import { useBannerSets } from '@/components/ai/copilot/banner/useBannerSets.js';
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
  buildAiQuotaStatus,
  countAiCreateUses,
  decodeGenerationIdsParam,
  dedupeAssumptions,
  dedupeDisplayMessages,
  dedupeSuggestions,
  encodeGenerationIdsParam,
  formatAllowlistedMissingFields,
  formatCopilotWarning,
  formatScheduleClockRange,
  scheduleSpansDays,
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
  bannerFormFromBrief,
  buildBannerBrief,
  buildBannerConstraints,
} from '@/components/ai/copilot/banner/bannerBrief.js';
import {
  AI_GENERATED_LABEL,
  bannerSelectionFromGeneration,
  mapBannerError,
} from '@/components/ai/copilot/banner/bannerState.js';
import { briefAnswers, confirmedForm } from '@/components/ai/copilot/eventFacts.js';
import { VN_TIMEZONE } from '@/lib/vnTime.js';

const ACTIVE_STATUSES = new Set(['QUEUED', 'RUNNING']);

const MANUAL_AI_TYPES = ['EVENT_DRAFT', 'SCHEDULE', 'BANNER'];

const TYPE_META = [
  { type: 'EVENT_DRAFT', label: 'Thông tin sự kiện', desc: 'Tên sự kiện, mô tả, hạng mục, địa điểm, thời gian & hạng vé', icon: FileText },
  { type: 'SCHEDULE', label: 'Lịch trình', desc: 'Các phiên và khung giờ diễn ra trong sự kiện', icon: Clock },
  { type: 'BANNER', label: 'Banner', desc: '4 phương án ảnh bìa sự kiện (chọn 1 ảnh)', icon: ImageIcon },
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

  // Brief + optional banner image prompt (no structured form inputs on this page)
  const [brief, setBrief] = useState(() => initialSnapshot?.brief || '');
  const [bannerImagePrompt, setBannerImagePrompt] = useState(
    () => initialSnapshot?.bannerImagePrompt || ''
  );
  const [validationError, setValidationError] = useState('');
  const [answers, setAnswers] = useState(null);
  const [confirmed, setConfirmed] = useState(() => initialSnapshot?.formInputs || {});

  // 3 checkboxes matching manual event creation, all ON by default
  const [selectedTypes, setSelectedTypes] = useState(() => new Set(MANUAL_AI_TYPES));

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
  const banners = useBannerSets(copilotApi, initialSnapshot?.bannerSets,
    searchParams.get('b') || initialSnapshot?.selectedBannerImageId || '');
  const { sets: bannerSets, append: fetchBannerBlobs, view: bannerView } = banners;
  const { images: bannerImages = [], loading: bannerImagesLoading, error: bannerImagesError } = bannerView;
  const selectedBannerImageId = banners.selected?.image.imageId || '';
  const selectedSetIndex = bannerSets.versions.findIndex(v => v.id === bannerSets.selected);

  const mountedRef = useRef(true);
  const genIdsByTypeRef = useRef({});
  const hydratedUrlKeyRef = useRef('');
  const ownUrlKeysRef = useRef(new Set());
  const pollTokenByTypeRef = useRef({});
  const pollingOptionsRef = useRef(pollingOptions);
  useEffect(() => {
    pollingOptionsRef.current = pollingOptions;
  }, [pollingOptions]);

  // Server-side daily usage; null (not loaded or failed) falls back to the static limits label.
  const [quota, setQuota] = useState(null);
  const refreshQuota = useCallback(async () => {
    try {
      const next = await copilotApi.getCopilotQuota();
      if (mountedRef.current) setQuota(next || null);
    } catch {
      if (mountedRef.current) setQuota(null);
    }
  }, [copilotApi]);

  useEffect(() => {
    if (copilotEnabled) refreshQuota();
  }, [copilotEnabled, refreshQuota]);

  const urlG = searchParams.get('g') || '';
  // Keep the localStorage snapshot (24 h, shared across tabs) in sync with ?g= so reload preserves user inputs & deselections
  useEffect(() => {
    if (!urlG) return;
    writeAiCreateSnapshot(urlG, {
      brief,
      formInputs: confirmed,
      bannerImagePrompt,
      deselectedFieldKeys,
      deselectedItemsByType,
      selectedBannerImageId: selectedBannerImageId || (banners.restoring ? initialSnapshot?.selectedBannerImageId : ''),
      bannerSets,
    });
  }, [
    urlG,
    confirmed,
    brief,
    bannerImagePrompt,
    deselectedFieldKeys,
    deselectedItemsByType,
    selectedBannerImageId, bannerSets, banners.restoring, initialSnapshot,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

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
        fetchBannerBlobs(succeededBanner);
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
    async (type, effectiveForm, improveFrom) => {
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
          // Standalone banners still need structured facts. Preview is local and quota-free.
          const facts = !effectiveForm?.title?.trim() && !improveFrom
            ? await copilotApi.previewBrief(brief.trim(), VN_TIMEZONE)
            : {};
          if (!mountedRef.current) return null;
          const bannerForm = bannerFormFromBrief(effectiveForm, brief, facts);
          const bannerBriefText = buildBannerBrief(bannerForm, bannerImagePrompt);
          const bannerConstraints = buildBannerConstraints(bannerForm);
          body = buildCreateGenerationBody({
            type: 'BANNER',
            brief: bannerBriefText,
            locale: 'vi-VN',
            timezone: VN_TIMEZONE,
            constraints: bannerConstraints,
            backgroundId: bannerSets.background?.id,
            improveFrom,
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
        syncUrlParams(genIdsByTypeRef.current.BANNER ? selectedBannerImageId : '');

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
      bannerSets.background,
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
    if (quotaStatus.blocked) {
      setValidationError(quotaStatus.reason);
      return;
    }

    setValidationError('');
    setRunningAll(true);
    let facts = {};
    if (selectedTypes.has('EVENT_DRAFT') || selectedTypes.has('SCHEDULE')) {
      try {
        const input = answers || briefAnswers(await copilotApi.previewBrief(trimmed, VN_TIMEZONE));
        if (!mountedRef.current) return;
        const result = confirmedForm(input, selectedTypes.has('SCHEDULE'));
        if (result.error) {
          setAnswers(input);
          setValidationError(result.error);
          setRunningAll(false);
          return;
        }
        facts = result.form;
      } catch (error) {
        setValidationError(mapAiError(error).message || 'Không thể đọc mô tả. Vui lòng thử lại.');
        setRunningAll(false);
        return;
      }
    }
    setAnswers(null);
    setConfirmed(facts);
    genIdsByTypeRef.current = {};
    setSearchParams({}, { replace: true });
    setDeselectedFieldKeys(new Set());
    setDeselectedItemsByType({
      SCHEDULE: new Set(),
      TIMELINE: new Set(),
      CHECKLIST: new Set(),
    });
    banners.reset();
    setByType(() => {
      const initial = {};
      for (const type of MANUAL_AI_TYPES) {
        if (selectedTypes.has(type)) {
          initial[type] = { generation: null, status: 'SUBMITTING', errorInfo: null };
        }
      }
      return initial;
    });

    try {
      const waves = planAiCreateWaves(Array.from(selectedTypes));
      let mergedForm = facts;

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
      refreshQuota();
    }
  };

  const bannerExhausted = quota?.banner?.remaining === 0;
  const handleRetryType = async (type, improveFrom) => {
    if (type === 'BANNER' && bannerExhausted) return;
    const mergedForm = mergeWave1Form(confirmed, byType.EVENT_DRAFT?.generation);
    if (type === 'SCHEDULE' && (!mergedForm.startDate || !mergedForm.endDate)) {
      setValidationError('Vui lòng bổ sung khung giờ trong mô tả trước khi tạo lại lịch trình.');
      return;
    }
    setRunningAll(true);
    try {
      await runSingleType(type, mergedForm, improveFrom);
    } finally {
      setRunningAll(false);
      refreshQuota();
    }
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
    () => mergeWave1Form(confirmed, byType.EVENT_DRAFT?.generation),
    [confirmed, byType.EVENT_DRAFT?.generation]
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

  const allAssumptions = useMemo(
    () =>
      dedupeAssumptions(
        MANUAL_AI_TYPES.map((type) => previews[type]?.assumptions || []),
        { filterVagueTime: !mergedFormForPreview.startDate }
      ),
    [previews, mergedFormForPreview.startDate]
  );

  const allSuggestions = useMemo(
    () =>
      dedupeSuggestions(
        MANUAL_AI_TYPES.filter(t => t !== 'BANNER').map(type => previews[type]?.suggestions || [])
      ),
    [previews]
  );

  const usesCount = useMemo(
    () => countAiCreateUses(Array.from(selectedTypes)),
    [selectedTypes]
  );

  const quotaStatus = useMemo(() => buildAiQuotaStatus(usesCount, quota), [usesCount, quota]);

  const hasAnySucceeded = AI_CREATE_TYPES.some(t => byType[t]?.generation?.status === 'SUCCEEDED') ||
    Boolean(banners.selected);

  // The draft preview owns selectable fields. Only carry answers directly for schedule-only runs.
  const handoffInputs = previews.EVENT_DRAFT ? {} : confirmed;

  const buildDraftPayload = (overrideInputs = {}) => {
    const generationsByType = {};
    for (const type of MANUAL_AI_TYPES) {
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
    const schedPreview = previews.SCHEDULE;
    if (schedPreview) {
      const excluded = deselectedItemsByType.SCHEDULE || new Set();
      selectedItemIdsByType.SCHEDULE = schedPreview.items
        .filter((it) => it.valid && !excluded.has(it.clientItemId))
        .map((it) => it.clientItemId);
    }

    const chosenBanner = banners.selected
      ? bannerSelectionFromGeneration(banners.selected.generation, banners.selected.image)
      : null;

    return buildAiHandoffDraft({
      baseForm: { ...handoffInputs, ...overrideInputs },
      generationsByType,
      selectedFieldKeys,
      selectedItemIdsByType,
      chosenBanner,
      brief,
    });
  };

  const navigateWithDraft = (aiDraft) => {
    const ids = MANUAL_AI_TYPES.map(t => t === 'BANNER'
      ? banners.selected?.generation.id : byType[t]?.generation?.id).filter(Boolean);
    const params = new URLSearchParams();
    const encoded = encodeGenerationIdsParam(ids);
    if (encoded) {
      params.set('g', encoded);
      writeAiCreateSnapshot(encoded, {
        brief,
        formInputs: handoffInputs,
        bannerImagePrompt,
        deselectedFieldKeys,
        deselectedItemsByType,
        selectedBannerImageId,
        bannerSets,
      });
    }
    if (selectedBannerImageId) params.set('b', selectedBannerImageId);
    const query = params.toString();

    navigate(`/organizer/events/create${query ? `?${query}` : ''}`, {
      state: { aiDraft },
    });
  };

  const handleUseDraft = () => {
    const aiDraft = buildDraftPayload({});
    navigateWithDraft(aiDraft);
  };

  if (!aiBuildEnabled || (!capabilitiesLoading && !copilotEnabled)) {
    return <Navigate to="/organizer/events/create" replace />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-slate-50/80 to-indigo-50/20 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        {/* Header Card */}
        <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-indigo-50/80 blur-2xl pointer-events-none" />

          <div className="relative flex items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
            <button
              type="button"
              onClick={() => navigate('/organizer/events')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100/80 hover:bg-indigo-50 text-xs font-bold text-slate-600 hover:text-indigo-700 transition whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Quay lại Danh sách Sự kiện</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/organizer/events/create')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-indigo-200 hover:text-indigo-700 text-xs font-bold text-slate-700 transition shadow-2xs whitespace-nowrap cursor-pointer shrink-0"
            >
              <span>Chuyển sang tạo thủ công</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          </div>

          <div className="relative flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Tạo bản nháp sự kiện bằng AI
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                AI tạo đề xuất theo từng phần để bạn xem trước và chọn lọc. Hệ thống không tự lưu hay xuất bản.
              </p>
            </div>
          </div>
        </div>

        {hydratingFromUrl && (
          <div className="px-4 py-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>Đang tải lại các đề xuất AI đã tạo...</span>
          </div>
        )}

        {/* Input Form: Prompt-only + 3 manual-equivalent sections */}
        <form onSubmit={handleGenerateAll} className="space-y-5">
          {/* Step 1: Event Idea Brief */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                  1
                </span>
                <label htmlFor="ai-create-brief" className="text-sm font-black text-slate-900">
                  Mô tả ý tưởng sự kiện <span className="text-rose-500">*</span>
                </label>
              </div>
              <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500">
                {brief.length}/{COPILOT_BRIEF_MAX_CHARS}
              </span>
            </div>

            <textarea
              id="ai-create-brief"
              rows={5}
              maxLength={COPILOT_BRIEF_MAX_CHARS}
              value={brief}
              disabled={runningAll}
              onChange={(e) => {
                setBrief(e.target.value);
                setAnswers(null);
                if (validationError) setValidationError('');
              }}
              placeholder="Ví dụ: Tổ chức workshop thực hành AI cho 80 sinh viên thiết kế tại TP.HCM, kéo dài 1 buổi sáng gồm 3 phiên thực hành..."
              className="w-full min-h-[136px] px-4 py-3.5 rounded-[10px] border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none text-sm text-slate-800 placeholder-slate-400 resize-y transition disabled:bg-slate-100"
            />

            <div className="flex items-start gap-2 pt-1 text-[11px] text-slate-500">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-700">Gợi ý để AI tạo chuẩn hơn:</strong> Nêu chủ đề, ngày giờ dự kiến, hình thức (Trực tiếp/Trực tuyến), địa điểm và số lượng khách (nếu thiếu, hệ thống sẽ hỏi lại ở bước xác nhận).
              </span>
            </div>
          </div>

          {/* Step 2: 3 Checkboxes matching Manual Creation + Daily Quota + Banner Prompt */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-black flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <h2 className="text-sm font-black text-slate-900">Phần nội dung muốn AI tạo</h2>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Khớp với các bước tạo sự kiện thủ công (Thông tin sự kiện, Lịch trình &amp; Banner)
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-bold px-3 py-1.5 rounded-full border ${
                  quotaStatus.blocked
                    ? 'text-amber-800 bg-amber-50 border-amber-300'
                    : 'text-indigo-700 bg-indigo-50 border-indigo-200/70'
                }`}
              >
                {quotaStatus.label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {TYPE_META.map(({ type, label, desc, icon }) => {
                const TypeIcon = icon;
                const checked = selectedTypes.has(type);
                return (
                  <label
                    key={type}
                    className={`flex items-start gap-3 p-3.5 rounded-2xl border transition cursor-pointer ${
                      checked
                        ? 'border-indigo-300 bg-indigo-50/40 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={runningAll}
                      onChange={() => toggleTypeCheckbox(type)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        checked ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <TypeIcon className="w-4 h-4" />
                    </div>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-slate-900">{label}</span>
                      <span className="block text-[11px] text-slate-500 leading-snug mt-0.5">{desc}</span>
                    </span>
                  </label>
                );
              })}
            </div>

            {/* Optional Banner Image Prompt (3e) */}
            {selectedTypes.has('BANNER') && (
              <div className="space-y-1.5 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="ai-banner-prompt" className="font-bold text-slate-700 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Mô tả hình ảnh mong muốn (tuỳ chọn cho Banner)</span>
                  </label>
                  <span className="font-mono text-[11px] text-slate-400">
                    {bannerImagePrompt.length}/{BANNER_IMAGE_PROMPT_MAX_CHARS}
                  </span>
                </div>
                <BannerBackground api={copilotApi} value={bannerSets.background}
                  onChange={banners.setBackground} busy={banners.busy} setBusy={banners.setBusy}
                  disabled={runningAll || hydratingFromUrl}>
                  <textarea
                    id="ai-banner-prompt" rows={3} maxLength={BANNER_IMAGE_PROMPT_MAX_CHARS}
                    disabled={runningAll} value={bannerImagePrompt}
                    onChange={e => setBannerImagePrompt(e.target.value)}
                    placeholder="Ví dụ: Phong cách tối giản, tông màu xanh dương đậm và ánh sáng neon hiện đại..."
                    className="block w-full resize-none bg-transparent px-3.5 py-3 text-xs leading-relaxed text-slate-800 outline-none"
                  />
                </BannerBackground>
              </div>
            )}

            {answers && (
              <fieldset disabled={runningAll} className="rounded-[12px] bg-indigo-50 p-4 space-y-3">
                <legend className="text-sm font-bold text-indigo-900">Xác nhận thông tin trước khi tạo</legend>
                <div className="flex flex-wrap gap-4 text-sm">
                  {['OFFLINE', 'ONLINE'].map((mode) => (
                    <label key={mode} className="flex items-center gap-2">
                      <input type="radio" name="eventFormat" checked={answers.eventFormat === mode}
                        onChange={() => { setAnswers({ ...answers, eventFormat: mode }); setValidationError(''); }} />
                      {mode === 'OFFLINE' ? 'Trực tiếp' : 'Trực tuyến'}
                    </label>
                  ))}
                </div>
                {(selectedTypes.has('SCHEDULE') || answers.startClock || answers.endClock) && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[['startDay', 'Ngày bắt đầu'], ['startClock', 'Giờ bắt đầu'],
                      ['endDay', 'Ngày kết thúc'], ['endClock', 'Giờ kết thúc']].map(([key, label]) => (
                      <label key={key} className="text-xs font-semibold text-slate-700">{label}
                        <input className="block mt-1.5 w-full h-11 rounded-[8px] px-3 py-2.5 bg-white border border-indigo-100 text-sm"
                          type={key.endsWith('Day') ? 'date' : 'time'} value={answers[key]}
                          onChange={(e) => {
                            const value = e.target.value;
                            const sameDay = key === 'startDay' && (!answers.endDay || answers.endDay === answers.startDay);
                            setAnswers({ ...answers, [key]: value, ...(sameDay ? { endDay: value } : {}) });
                            setValidationError('');
                          }} />
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
            )}

            {validationError && (
              <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              {quotaStatus.blocked ? (
                <span className="text-[11px] font-semibold text-amber-700">{quotaStatus.reason}</span>
              ) : (
                <span className="text-[11px] text-slate-500">
                  AI sẽ tạo lần lượt từng phần; bạn có thể tải lại trang mà không tốn thêm lượt.
                </span>
              )}
              <button
                type="submit"
                disabled={
                  runningAll || banners.busy || hydratingFromUrl || Object.values(byType).some(x => ACTIVE_STATUSES.has(x.status)) || !brief.trim() || selectedTypes.size === 0 || quotaStatus.blocked
                }
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-600/20 transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer active:scale-95"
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
              ? formatAllowlistedMissingFields(preview.missingFields)
              : [];
            const rawAssumptions = preview ? preview.assumptions : [];
            const hasNoDate = !mergedFormForPreview.startDate;
            const hasVagueTime = hasNoDate && rawAssumptions.some((a) => isVagueTimeAssumption(a));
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
                        disabled={runningAll || banners.busy || bannerExhausted}
                        title={bannerExhausted ? 'Đã hết lượt tạo banner hôm nay' : undefined}
                        onClick={() => handleRetryType('BANNER')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{bannerExhausted ? 'Đã hết lượt banner' : 'Tạo lại (tốn 1 lượt banner)'}</span>
                      </button>
                    )}
                    {isFailed && type !== 'BANNER' && (
                      <button
                        type="button"
                        disabled={runningAll}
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
                      const scheduleRange =
                        type === 'SCHEDULE'
                          ? formatScheduleClockRange(it, {
                              multiDay: scheduleSpansDays(preview.items.map((entry) => entry.item)),
                            })
                          : '';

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
                              {type === 'SCHEDULE' ? (
                                scheduleRange && <span>Thời gian: {scheduleRange}</span>
                              ) : (
                                it.startTime && (
                                  <span>
                                    Thời gian: {formatIsoPreview(it.startTime)}
                                    {it.endTime ? ` - ${formatIsoPreview(it.endTime)}` : ''}
                                  </span>
                                )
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

                {type === 'EVENT_DRAFT' && entry.generation?.artifact?.ticketTypes?.length > 0 && (
                  <div className="rounded-[10px] bg-indigo-50/70 p-4 text-sm">
                    <h3 className="font-bold text-indigo-900">Hạng vé</h3>
                    {entry.generation.artifact.ticketTypes.map((ticket, index) => (
                      <div key={index} className="grid grid-cols-3 gap-2 py-2 border-b border-indigo-100">
                        <strong>{ticket.name}</strong>
                        <span>{ticket.price == null ? 'Chưa có giá' : ticket.price === 0 ? 'Miễn phí' : ticket.price.toLocaleString('vi-VN') + ' đ'}</span>
                        <span>{ticket.totalQuantity == null ? 'Chưa có số lượng' : ticket.totalQuantity + ' vé'}</span>
                      </div>
                    ))}
                    <p className="mt-2 text-xs">Kiểm tra, bổ sung hoặc xóa hạng vé tại bước 4 trước khi lưu.</p>
                  </div>
                )}

                {/* Auxiliary box for missingFields / warnings / vague-time hint */}
                {preview &&
                  (missingList.length > 0 ||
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
                {type === 'BANNER' && bannerSets.versions.length > 0 && (
                  <div className="space-y-3">
                    {bannerSets.versions.length > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-3">
                          <button type="button" aria-label="Bộ banner trước" disabled={banners.index <= 0}
                            className="rounded-lg border border-slate-200 p-2 disabled:opacity-30"
                            onClick={() => banners.go(banners.index - 1)}><ArrowLeft size={14}/></button>
                          <span className="font-bold text-slate-700">Phiên bản {banners.index + 1}/{bannerSets.versions.length}</span>
                          <button type="button" aria-label="Bộ banner sau" disabled={banners.index >= bannerSets.versions.length - 1}
                            className="rounded-lg border border-slate-200 p-2 disabled:opacity-30"
                            onClick={() => banners.go(banners.index + 1)}><ArrowRight size={14}/></button>
                        </div>
                        {selectedSetIndex >= 0 && <button type="button" className="font-semibold text-indigo-600"
                          onClick={() => banners.go(selectedSetIndex)}>Ảnh đã chọn ở phiên bản {selectedSetIndex + 1}</button>}
                      </div>
                    )}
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
                                banners.choose(img);
                                syncUrlParams(img.imageId);
                              }}
                              className={`relative rounded-2xl overflow-hidden border-2 transition cursor-pointer text-left ${
                                isSelected
                                  ? 'border-indigo-600 ring-4 ring-indigo-500/20'
                                  : 'border-slate-200 hover:border-indigo-300'
                              }`}
                            >
                              <div className="aspect-video w-full bg-slate-900 overflow-hidden">
                                <img
                                  src={img.objectUrl}
                                  alt={`Banner phương án ${idx + 1}`}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <span className="inline-block px-3 py-2 text-xs font-semibold text-slate-700">
                                {img.source === 'USER_BACKGROUND' ? 'Từ ảnh nền của bạn' : AI_GENERATED_LABEL} #{idx + 1}
                              </span>
                              {isSelected && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-600 text-white">
                                  <Check className="w-3 h-3" />
                                  Đã chọn
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {bannerView.generation?.suggestions?.length > 0 &&
                      !bannerSets.versions[banners.index]?.dismissed && (
                      <section className="bg-slate-50/90 p-4 sm:p-5 rounded-[12px] border border-slate-200/80 space-y-2 text-xs">
                        <h3 className="flex items-center gap-2 text-slate-700 font-bold">
                          <Lightbulb className="w-4 h-4 text-indigo-500"/>Gợi ý cải thiện banner
                        </h3>
                        {bannerView.generation.artifact.images.some(img => img.suggestion) ? (
                          <div className="space-y-3">
                            {bannerView.generation.artifact.images.map((img, index) => img.suggestion && (
                              <div key={img.imageId} className="rounded-[8px] border border-slate-200 bg-white px-4 py-3">
                                <p className="font-bold text-slate-800">Banner {index + 1} · {img.source === 'USER_BACKGROUND' ? 'Từ ảnh nền của bạn' : AI_GENERATED_LABEL}</p>
                                <p className="mt-1 leading-relaxed text-slate-600">{img.suggestion}</p>
                              </div>
                            ))}
                            <p className="text-slate-500">Chỉ chỉnh các ảnh có góp ý. Những ảnh khác được giữ nguyên. Sau khi chỉnh, AI sẽ không đánh giá lại.</p>
                          </div>
                        ) : <>
                        {bannerView.generation.artifact.reviewSummary &&
                          <p className="text-slate-600 leading-relaxed">{bannerView.generation.artifact.reviewSummary}</p>}
                        <ul className="list-disc list-inside text-slate-600 space-y-1">
                          {bannerView.generation.suggestions.map(s => <li key={s}>{s}</li>)}
                        </ul>
                        </>}
                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          <button type="button" disabled={isBusy || runningAll || banners.busy || bannerExhausted}
                            onClick={() => handleRetryType('BANNER', bannerView.generation.id)}
                            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 font-bold text-white disabled:opacity-50">
                            <Sparkles size={14}/>{bannerExhausted ? 'Đã hết lượt banner' : 'Tạo lại theo gợi ý · 1 lượt banner'}
                          </button>
                          <button type="button" className="font-semibold text-slate-600" onClick={banners.dismiss}>Bỏ qua</button>
                        </div>
                      </section>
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

          {/* Deduped cross-part assumptions in warning style (separate from suggestions) */}
          {allAssumptions.length > 0 && (
            <section className="bg-amber-50/80 p-4 sm:p-5 rounded-3xl border border-amber-200 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-amber-900 font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>AI đã tự giả định — kiểm tra lại</span>
              </div>
              <ul className="list-disc list-inside text-amber-800 space-y-1">
                {allAssumptions.map((assumption, idx) => (
                  <li key={idx}>{assumption}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Deduped cross-part suggestions in a lighter style */}
          {allSuggestions.length > 0 && (
            <section className="bg-slate-50/90 p-4 sm:p-5 rounded-3xl border border-slate-200/80 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 font-bold">
                <Lightbulb className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>Gợi ý bổ sung</span>
              </div>
              <ul className="list-disc list-inside text-slate-600 space-y-1">
                {allSuggestions.map((suggestion, idx) => (
                  <li key={idx}>{suggestion}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Sticky Handoff Bar (3g) */}
        {hasAnySucceeded && (
          <div className="sticky bottom-4 z-20 bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-indigo-200 shadow-lg flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-600">
              Bản nháp sẽ được chuyển sang biểu mẫu sự kiện để bạn kiểm tra, điền phần còn thiếu và lưu.
            </p>
            <button
              type="button"
              disabled={runningAll || banners.restoring || !!bannerImagesLoading}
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
