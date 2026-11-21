import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Plus,
  RefreshCw,
  AlertCircle,
  FileText,
  Clock,
  Calendar,
  ChevronRight,
  Trash2,
  Ban,
  Info,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import { aiKnowledgeApi } from '@/services/core/aiService.js';
import { newIdempotencyKey } from '@/services/ai/aiChatApi.js';
import { eventService } from '@/services/events/eventService';
import { DocumentStatusBadges } from '@/components/ai/knowledge/DocumentStatusBadges.jsx';
import { DocumentForm } from '@/components/ai/knowledge/DocumentForm.jsx';
import { VersionActions } from '@/components/ai/knowledge/VersionActions.jsx';
import { JobStatus } from '@/components/ai/knowledge/JobStatus.jsx';
import {
  EMPTY_KNOWLEDGE_MESSAGE,
  ORGANIZER_SOURCE_TYPES,
  ORGANIZER_SCOPES,
  SOURCE_TYPE_LABELS,
  SCOPE_LABELS,
  LOCALE_LABELS,
  createInitialPageState,
  applyPageSuccess,
  mapKnowledgeError,
  validateWithdrawForm,
} from '@/components/ai/knowledge/knowledgeState.js';

const PAGE_LIMIT = 20;

function formatDateTime(iso, timeZone) {
  if (!iso) return 'Không giới hạn';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  if (timeZone) {
    try {
      return date.toLocaleString('vi-VN', { timeZone });
    } catch {
      return date.toLocaleString('vi-VN');
    }
  }
  return date.toLocaleString('vi-VN');
}

function normalizeEventList(response) {
  const raw = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response?.data?.items)
    ? response.data.items
    : [];
  return raw
    .filter((ev) => ev && ev.id)
    .map((ev) => ({
      id: ev.id,
      title: ev.title || ev.name || ev.id,
      timezone: ev.timezone || null,
      status: ev.status || null,
    }));
}

export function OrganizerKnowledgePage() {
  const capabilities = useAiCapabilities();
  const buildEnabled = isAiBuildEnabled(import.meta.env);
  const knowledgeEnabled =
    buildEnabled && capabilities?.states?.knowledge?.enabled === true;

  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState(null);
  const [selectedEventId, setSelectedEventId] = useState('');

  const [page, setPage] = useState(createInitialPageState);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const [formMode, setFormMode] = useState(null); // null | 'create' | 'newVersion'
  const [formError, setFormError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyAction, setBusyAction] = useState(null);

  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawError, setWithdrawError] = useState(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [activeJob, setActiveJob] = useState(null);

  const idempotencyKeysRef = useRef({});
  const getActionKey = useCallback((actionTag) => {
    if (!idempotencyKeysRef.current[actionTag]) {
      idempotencyKeysRef.current[actionTag] = newIdempotencyKey('know');
    }
    return idempotencyKeysRef.current[actionTag];
  }, []);
  const clearActionKey = useCallback((actionTag) => {
    delete idempotencyKeysRef.current[actionTag];
  }, []);

  const selectedEvent = useMemo(
    () => events.find((ev) => ev.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const fetchOwnEvents = useCallback(async () => {
    if (!knowledgeEnabled) return;
    setEventsLoading(true);
    setEventsError(null);
    try {
      const res = await eventService.getEvents();
      const normalized = normalizeEventList(res);
      setEvents(normalized);
      setSelectedEventId((prev) => {
        if (prev && normalized.some((ev) => ev.id === prev)) {
          return prev;
        }
        return normalized[0]?.id || '';
      });
    } catch {
      setEventsError('Không thể tải danh sách sự kiện của bạn. Vui lòng thử lại sau.');
    } finally {
      setEventsLoading(false);
    }
  }, [knowledgeEnabled]);

  useEffect(() => {
    if (!knowledgeEnabled) return;
    fetchOwnEvents();
  }, [knowledgeEnabled, fetchOwnEvents]);

  const fetchDocuments = useCallback(
    async (eventId, { cursor = null, append = false } = {}) => {
      if (!knowledgeEnabled || !eventId) return;
      setPage((prev) => ({
        ...prev,
        loading: !append,
        loadingMore: append,
        error: null,
      }));

      try {
        const params = { eventId, limit: PAGE_LIMIT };
        if (cursor) {
          params.cursor = cursor;
        }
        const data = await aiKnowledgeApi.listDocuments(params);
        setPage((prev) => applyPageSuccess(prev, data, { append }));
      } catch (err) {
        const mapped = mapKnowledgeError(err);
        setPage((prev) => ({
          ...prev,
          loading: false,
          loadingMore: false,
          error: mapped.message,
        }));
      }
    },
    [knowledgeEnabled]
  );

  useEffect(() => {
    if (!knowledgeEnabled || !selectedEventId) {
      setPage(createInitialPageState());
      return;
    }
    fetchDocuments(selectedEventId);
  }, [knowledgeEnabled, selectedEventId, fetchDocuments]);

  const handleSelectEvent = (nextEventId) => {
    setSelectedEventId(nextEventId);
    setSelectedId(null);
    setDetail(null);
    setDetailError(null);
    setActionError(null);
    setFormMode(null);
    setFormError(null);
    setActiveJob(null);
  };

  const loadDocumentDetail = useCallback(
    async (id, documentVersion = undefined) => {
      if (!id || !knowledgeEnabled) return null;
      setSelectedId(id);
      setDetailLoading(true);
      setDetailError(null);
      setActionError(null);
      try {
        const params =
          documentVersion !== undefined ? { documentVersion } : {};
        const doc = await aiKnowledgeApi.getDocument(id, params);
        setDetail(doc);
        return doc;
      } catch (err) {
        const mapped = mapKnowledgeError(err);
        setDetailError(mapped.message);
        return null;
      } finally {
        setDetailLoading(false);
      }
    },
    [knowledgeEnabled]
  );

  const handleVersionConflictRefetch = async (docId) => {
    if (selectedEventId) {
      await fetchDocuments(selectedEventId);
    }
    if (docId) {
      await loadDocumentDetail(docId);
    }
  };

  const handleCreateOrVersionSubmit = async (normalizedPayload) => {
    const isCreate = formMode === 'create';
    const actionTag = isCreate
      ? 'createDocument'
      : `createVersion:${detail?.id}:${detail?.version}`;
    const key = getActionKey(actionTag);

    setBusyAction(isCreate ? 'create' : 'newVersion');
    setFormError(null);
    setActionError(null);

    try {
      let saved;
      if (isCreate) {
        saved = await aiKnowledgeApi.createDocument(normalizedPayload, key);
        toast.success('Đã tạo bản nháp nguồn tri thức sự kiện.');
      } else {
        saved = await aiKnowledgeApi.createVersion(
          detail.id,
          { expectedVersion: detail.version, ...normalizedPayload },
          key
        );
        toast.success(`Đã tạo phiên bản mới v${saved.documentVersion}.`);
      }

      clearActionKey(actionTag);
      setFormMode(null);
      setDetail(saved);
      setSelectedId(saved?.id ?? null);

      const targetEventId = saved?.eventId || selectedEventId;
      if (saved?.eventId && saved.eventId !== selectedEventId) {
        setSelectedEventId(saved.eventId);
      } else if (targetEventId) {
        await fetchDocuments(targetEventId);
      }
    } catch (err) {
      const mapped = mapKnowledgeError(err);
      setFormError(mapped);
      if (mapped.shouldRefetch) {
        await handleVersionConflictRefetch(detail?.id);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitForReview = async () => {
    if (!detail) return;
    const actionTag = `submit:${detail.id}:${detail.documentVersion}:${detail.version}`;
    const key = getActionKey(actionTag);
    setBusyAction('submit');
    setActionError(null);
    try {
      const updated = await aiKnowledgeApi.submitVersion(
        detail.id,
        detail.documentVersion,
        { expectedVersion: detail.version },
        key
      );
      clearActionKey(actionTag);
      setDetail(updated);
      if (updated?.approvalStatus === 'PENDING_REVIEW') {
        toast.success('Đã gửi duyệt. Trạng thái hiện tại: Chờ duyệt.');
      } else if (updated?.approvalStatus === 'APPROVED') {
        toast.success('Nguồn riêng tư đã được tự động duyệt (APPROVED).');
      } else {
        toast.success('Đã gửi phiên bản nguồn tri thức.');
      }
      await fetchDocuments(selectedEventId);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
      setActionError(mapped);
      toast.error(mapped.message);
      if (mapped.shouldRefetch) {
        await handleVersionConflictRefetch(detail.id);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleActivate = async () => {
    if (!detail) return;
    const actionTag = `activate:${detail.id}:${detail.documentVersion}:${detail.version}`;
    const key = getActionKey(actionTag);
    setBusyAction('activate');
    setActionError(null);
    try {
      const updated = await aiKnowledgeApi.activateVersion(
        detail.id,
        detail.documentVersion,
        { expectedVersion: detail.version },
        key
      );
      clearActionKey(actionTag);
      setDetail(updated);
      toast.success('Đã kích hoạt phiên bản tài liệu cho RAG.');
      await fetchDocuments(selectedEventId);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
      setActionError(mapped);
      toast.error(mapped.message);
      if (mapped.shouldRefetch) {
        await handleVersionConflictRefetch(detail.id);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleReindex = async () => {
    if (!detail) return;
    const actionTag = `reindex:${detail.id}:${detail.documentVersion}:${detail.version}`;
    const key = getActionKey(actionTag);
    setBusyAction('reindex');
    setActionError(null);
    try {
      const accepted = await aiKnowledgeApi.reindex(
        detail.id,
        {
          documentVersion: detail.documentVersion,
          expectedVersion: detail.version,
        },
        key
      );
      clearActionKey(actionTag);
      if (accepted?.jobId) {
        setActiveJob({
          id: accepted.jobId,
          documentId: accepted.documentId,
          documentVersion: accepted.documentVersion,
          status: accepted.status || 'QUEUED',
        });
      }
      toast.success('Đã tạo tác vụ lập lại chỉ mục.');
      await loadDocumentDetail(detail.id, detail.documentVersion);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
      setActionError(mapped);
      toast.error(mapped.message);
      if (mapped.shouldRefetch) {
        await handleVersionConflictRefetch(detail.id);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmWithdraw = async (e) => {
    e.preventDefault();
    if (!detail) return;
    const validation = validateWithdrawForm({ reason: withdrawReason });
    if (!validation.valid) {
      setWithdrawError(validation.errors.reason);
      return;
    }

    const actionTag = `withdraw:${detail.id}:${detail.documentVersion}:${detail.version}`;
    const key = getActionKey(actionTag);
    setBusyAction('withdraw');
    setWithdrawError(null);
    try {
      const updated = await aiKnowledgeApi.withdrawVersion(
        detail.id,
        detail.documentVersion,
        { expectedVersion: detail.version, reason: validation.normalized.reason },
        key
      );
      clearActionKey(actionTag);
      setWithdrawModalOpen(false);
      setWithdrawReason('');
      setDetail(updated);
      toast.success('Đã thu hồi phiên bản và ngừng truy xuất ngay.');
      await fetchDocuments(selectedEventId);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
      setWithdrawError(mapped.message);
      if (mapped.shouldRefetch) {
        await handleVersionConflictRefetch(detail.id);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!detail) return;
    setBusyAction('delete');
    setActionError(null);
    try {
      await aiKnowledgeApi.deleteDocument(detail.id, detail.version);
      setDeleteConfirmOpen(false);
      setDetail(null);
      setSelectedId(null);
      toast.success('Đã xóa tài liệu và thu hồi quyền truy xuất.');
      await fetchDocuments(selectedEventId);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
      setActionError(mapped);
      toast.error(mapped.message);
      if (mapped.shouldRefetch) {
        await handleVersionConflictRefetch(detail.id);
      }
    } finally {
      setBusyAction(null);
    }
  };

  if (capabilities.loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500/20 border-t-indigo-600" />
      </div>
    );
  }

  if (!knowledgeEnabled) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <BookOpen className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Quản lý nguồn tri thức AI hiện đang tắt
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Tính năng này chưa được bật trong cấu hình hệ thống hiện tại.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-indigo-600" aria-hidden="true" />
            <span>Nguồn tri thức AI cho Sự kiện</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý FAQ và chính sách cho các sự kiện bạn sở hữu. Nguồn công khai cần Admin duyệt trước khi kích hoạt.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => selectedEventId && fetchDocuments(selectedEventId)}
            disabled={!selectedEventId || page.loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${page.loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            disabled={!selectedEventId}
            onClick={() => {
              clearActionKey('createDocument');
              setFormError(null);
              setActionError(null);
              setFormMode('create');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tạo nguồn mới</span>
          </button>
        </div>
      </div>

      {/* Own Event Picker */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label
            htmlFor="organizer-knowledge-event-picker"
            className="flex items-center gap-2 text-xs font-bold text-slate-700"
          >
            <Calendar className="w-4 h-4 text-indigo-600" aria-hidden="true" />
            <span>Sự kiện của bạn</span>
          </label>
          {selectedEvent?.timezone && (
            <span className="text-[11px] text-slate-500">
              Múi giờ sự kiện: <strong className="text-slate-700">{selectedEvent.timezone}</strong>
            </span>
          )}
        </div>

        {eventsLoading ? (
          <p className="mt-2 text-xs text-slate-500">Đang tải danh sách sự kiện của bạn...</p>
        ) : eventsError ? (
          <div
            role="alert"
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              {eventsError}
            </span>
            <button
              type="button"
              onClick={fetchOwnEvents}
              className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : events.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            Bạn chưa có sự kiện nào. Hãy tạo sự kiện trước khi thêm nguồn tri thức AI.
          </p>
        ) : (
          <select
            id="organizer-knowledge-event-picker"
            value={selectedEventId}
            onChange={(e) => handleSelectEvent(e.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Active Job Status */}
      {activeJob?.id && (
        <JobStatus
          key={activeJob.id}
          jobId={activeJob.id}
          initialJob={activeJob}
          onTerminal={(job) => {
            if (job?.documentId) {
              loadDocumentDetail(job.documentId, job.documentVersion);
            }
            if (selectedEventId) {
              fetchDocuments(selectedEventId);
            }
          }}
          onClose={() => setActiveJob(null)}
        />
      )}

      {/* Create / New Version Form Panel */}
      {formMode && (
        <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {formMode === 'create'
                ? 'Tạo nguồn tri thức sự kiện mới'
                : `Tạo phiên bản mới cho "${detail?.title}"`}
            </h2>
            <button
              type="button"
              onClick={() => {
                setFormMode(null);
                setFormError(null);
              }}
              aria-label="Đóng biểu mẫu"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <DocumentForm
            key={
              formMode === 'create'
                ? `create-form-${selectedEventId}`
                : `new-version-${detail?.id}-${detail?.documentVersion}`
            }
            mode={formMode}
            initialValues={formMode === 'newVersion' ? detail : null}
            allowedSourceTypes={ORGANIZER_SOURCE_TYPES}
            allowedScopes={ORGANIZER_SCOPES}
            defaultSourceType="EVENT_FAQ"
            defaultScope="EVENT_PUBLIC"
            defaultEventId={selectedEventId}
            eventOptions={events}
            submitting={busyAction === 'create' || busyAction === 'newVersion'}
            serverError={formError}
            onSubmit={handleCreateOrVersionSubmit}
            onCancel={() => {
              setFormMode(null);
              setFormError(null);
            }}
          />
        </div>
      )}

      {/* Main Split View: List + Detail */}
      {selectedEventId && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Document List */}
          <div className="lg:col-span-5 space-y-3">
            {page.error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{page.error}</span>
              </div>
            )}

            {page.loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                Đang tải danh sách nguồn tri thức...
              </div>
            ) : page.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <FileText className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-slate-600">
                  {EMPTY_KNOWLEDGE_MESSAGE}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {page.items.map((item) => {
                  const isSelected = selectedId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border bg-white p-4 transition ${
                        isSelected
                          ? 'border-indigo-500 ring-2 ring-indigo-500/15 shadow-sm'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => loadDocumentDetail(item.id)}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900 line-clamp-2">
                            {item.title}
                          </h3>
                          <ChevronRight
                            className="w-4 h-4 shrink-0 text-slate-400 mt-0.5"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          v{item.documentVersion} •{' '}
                          {SOURCE_TYPE_LABELS[item.sourceType] || item.sourceType} •{' '}
                          {SCOPE_LABELS[item.scope] || item.scope}
                        </p>
                        <div className="mt-2.5">
                          <DocumentStatusBadges
                            approvalStatus={item.approvalStatus}
                            indexStatus={item.indexStatus}
                            isActive={item.isActive}
                            compact
                          />
                        </div>
                      </button>
                    </div>
                  );
                })}

                {page.hasMore && (
                  <button
                    type="button"
                    disabled={page.loadingMore}
                    onClick={() =>
                      fetchDocuments(selectedEventId, {
                        cursor: page.nextCursor,
                        append: true,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    {page.loadingMore ? 'Đang tải thêm...' : 'Tải thêm'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Document Detail Panel */}
          <div className="lg:col-span-7">
            {detailLoading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                Đang tải chi tiết tài liệu...
              </div>
            ) : detailError ? (
              <div
                role="alert"
                className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
              >
                {detailError}
              </div>
            ) : !detail ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
                Chọn một tài liệu ở danh sách bên trái để xem chi tiết và thao tác phiên bản.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="text-lg font-bold text-slate-900">{detail.title}</h2>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      Nội dung v{detail.documentVersion} (Rev {detail.version})
                    </span>
                  </div>

                  <DocumentStatusBadges
                    approvalStatus={detail.approvalStatus}
                    indexStatus={detail.indexStatus}
                    isActive={detail.isActive}
                  />
                </div>

                {actionError?.message && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{actionError.message}</span>
                  </div>
                )}

                {detail.approvalStatus === 'PENDING_REVIEW' && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
                  >
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
                    <span>
                      <strong>Chờ duyệt:</strong> Tài liệu công khai này đang chờ Admin kiểm duyệt trước khi có thể kích hoạt.
                    </span>
                  </div>
                )}

                {detail.scope === 'EVENT_OWNER_ONLY' && (
                  <div
                    role="note"
                    className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700"
                  >
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
                    <span>
                      Nguồn <strong>EVENT_OWNER_ONLY</strong> được máy chủ tự động duyệt khi gửi và{' '}
                      <strong>không bao giờ dùng để trả lời Attendee trong MVP</strong>.
                    </span>
                  </div>
                )}

                {/* REJECTED reason shown ONLY from DocumentDetail */}
                {detail.approvalStatus === 'REJECTED' && detail.reviewReason && (
                  <div
                    role="note"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
                  >
                    <p className="font-bold">Lý do từ chối:</p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{detail.reviewReason}</p>
                  </div>
                )}

                {/* Metadata grid */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-slate-500">Loại nguồn: </span>
                    <span className="font-semibold text-slate-800">
                      {SOURCE_TYPE_LABELS[detail.sourceType] || detail.sourceType}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Phạm vi: </span>
                    <span className="font-semibold text-slate-800">
                      {SCOPE_LABELS[detail.scope] || detail.scope}
                    </span>
                  </div>
                  {detail.eventId && (
                    <div>
                      <span className="text-slate-500">Sự kiện: </span>
                      <span className="font-semibold text-slate-800">
                        {events.find((ev) => ev.id === detail.eventId)?.title || detail.eventId}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500">Ngôn ngữ: </span>
                    <span className="font-semibold text-slate-800">
                      {LOCALE_LABELS[detail.locale] || detail.locale}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="text-slate-500">Hiệu lực từ: </span>
                    <span className="font-medium text-slate-800">
                      {formatDateTime(detail.effectiveFrom, selectedEvent?.timezone)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="text-slate-500">Hiệu lực đến: </span>
                    <span className="font-medium text-slate-800">
                      {formatDateTime(detail.effectiveTo, selectedEvent?.timezone)}
                    </span>
                  </div>
                </div>

                {/* AC-20 immutability explanation */}
                <p className="text-[11px] text-slate-500">
                  Phạm vi hiển thị và Sự kiện không thể thay đổi sau khi tạo. Muốn đổi phạm vi hiển thị, bạn cần tạo một nguồn mới (và chờ Admin duyệt nếu là công khai).
                </p>

                {/* Version Actions (no review action for Organizers) */}
                <VersionActions
                  document={detail}
                  busyAction={busyAction}
                  allowReview={false}
                  onSubmitForReview={handleSubmitForReview}
                  onActivate={handleActivate}
                  onWithdraw={() => {
                    clearActionKey(
                      `withdraw:${detail.id}:${detail.documentVersion}:${detail.version}`
                    );
                    setWithdrawError(null);
                    setWithdrawReason('');
                    setWithdrawModalOpen(true);
                  }}
                  onDelete={() => setDeleteConfirmOpen(true)}
                  onReindex={handleReindex}
                  onOpenNewVersion={() => {
                    clearActionKey(`createVersion:${detail.id}:${detail.version}`);
                    setFormError(null);
                    setActionError(null);
                    setFormMode('newVersion');
                  }}
                />

                {/* Plain text content (never rendered as HTML) */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Nội dung văn bản thuần
                  </h3>
                  <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
                    {detail.text}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Withdraw Reason Modal */}
      {withdrawModalOpen && detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="withdraw-modal-title"
        >
          <form
            onSubmit={handleConfirmWithdraw}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="withdraw-modal-title" className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Ban className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Thu hồi phiên bản v{detail.documentVersion}</span>
              </h3>
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Thao tác này sẽ ngừng truy xuất RAG và vô hiệu hóa trích dẫn ngay lập tức.
            </p>
            <div>
              <label htmlFor="withdraw-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                Lý do thu hồi <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="withdraw-reason"
                rows={3}
                value={withdrawReason}
                onChange={(e) => {
                  setWithdrawReason(e.target.value);
                  if (withdrawError) setWithdrawError(null);
                }}
                placeholder="Nhập lý do thu hồi tài liệu..."
                className="w-full rounded-none border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              {withdrawError && (
                <p className="mt-1 text-xs text-rose-600">{withdrawError}</p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busyAction === 'withdraw'}
                onClick={() => setWithdrawModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busyAction === 'withdraw'}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'withdraw' ? 'Đang thu hồi...' : 'Xác nhận thu hồi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmOpen && detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <h3 id="delete-modal-title" className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-600" aria-hidden="true" />
              <span>Xóa nguồn tri thức?</span>
            </h3>
            <p className="text-xs text-slate-600">
              Bạn có chắc chắn muốn xóa tài liệu <strong>{detail.title}</strong>? Quyền truy xuất sẽ bị thu hồi ngay lập tức và dữ liệu vector sẽ được dọn dẹp bất đồng bộ.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={() => setDeleteConfirmOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'delete' ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default OrganizerKnowledgePage;
