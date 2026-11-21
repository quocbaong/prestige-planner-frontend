import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Plus,
  AlertCircle,
  FileText,
  Clock,
  Globe,
  ClipboardCheck,
  ChevronRight,
  Trash2,
  Ban,
  X,
  ShieldCheck,
  HelpCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAiCapabilities } from '@/hooks/useAiCapabilities.js';
import { isAiBuildEnabled } from '@/services/ai/aiFlags.js';
import { aiKnowledgeApi } from '@/services/core/aiService.js';
import { newIdempotencyKey } from '@/services/ai/aiChatApi.js';
import { DocumentStatusBadges } from '@/components/ai/knowledge/DocumentStatusBadges.jsx';
import { DocumentForm } from '@/components/ai/knowledge/DocumentForm.jsx';
import { VersionActions } from '@/components/ai/knowledge/VersionActions.jsx';
import { ReviewDialog } from '@/components/ai/knowledge/ReviewDialog.jsx';
import { JobStatus } from '@/components/ai/knowledge/JobStatus.jsx';
import {
  EMPTY_KNOWLEDGE_MESSAGE,
  SOURCE_TYPE_LABELS,
  SCOPE_LABELS,
  LOCALE_LABELS,
  createInitialPageState,
  applyPageSuccess,
  getAllowedVersionActions,
  mapKnowledgeError,
  validateWithdrawForm,
} from '@/components/ai/knowledge/knowledgeState.js';

const TABS = [
  { id: 'platform', label: 'Nguồn nền tảng (PLATFORM_PUBLIC)', icon: Globe },
  { id: 'review', label: 'Hàng đợi duyệt (PENDING_REVIEW)', icon: ClipboardCheck },
];

const PAGE_LIMIT = 20;

function formatDateTime(iso) {
  if (!iso) return 'Không giới hạn';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN');
}

export function AdminKnowledgePage() {
  const capabilities = useAiCapabilities();
  const buildEnabled = isAiBuildEnabled(import.meta.env);
  const knowledgeEnabled =
    buildEnabled && capabilities?.states?.knowledge?.enabled === true;

  const [activeTab, setActiveTab] = useState('platform');
  const [platformPage, setPlatformPage] = useState(createInitialPageState);
  const [reviewPage, setReviewPage] = useState(createInitialPageState);

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const [formMode, setFormMode] = useState(null); // null | 'create' | 'newVersion'
  const [formError, setFormError] = useState(null);
  const [busyAction, setBusyAction] = useState(null);

  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [previousApprovedDoc, setPreviousApprovedDoc] = useState(null);
  const [reviewError, setReviewError] = useState(null);

  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawError, setWithdrawError] = useState(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [activeJob, setActiveJob] = useState(null);

  // Per-action Idempotency-Key store: created once per user action, reused on retry, cleared on success/cancel.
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

  const fetchTabList = useCallback(
    async (tab, { cursor = null, append = false } = {}) => {
      if (!knowledgeEnabled) return;

      const setPage = tab === 'platform' ? setPlatformPage : setReviewPage;
      setPage((prev) => ({
        ...prev,
        loading: !append,
        loadingMore: append,
        error: null,
      }));

      try {
        const params =
          tab === 'platform'
            ? { scope: 'PLATFORM_PUBLIC', limit: PAGE_LIMIT }
            : { status: 'PENDING_REVIEW', limit: PAGE_LIMIT };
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
    if (!knowledgeEnabled) return;
    fetchTabList(activeTab);
  }, [knowledgeEnabled, activeTab, fetchTabList]);

  const loadDocumentDetail = useCallback(
    async (id, documentVersion = undefined) => {
      if (!id || !knowledgeEnabled) return null;
      setSelectedId(id);
      setDetailLoading(true);
      setDetailError(null);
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

  const findPreviousApprovedVersion = useCallback(async (doc) => {
    if (!doc || !doc.id || !doc.documentVersion || doc.documentVersion <= 1) {
      return null;
    }
    const maxLookback = Math.max(1, doc.documentVersion - 5);
    for (let v = doc.documentVersion - 1; v >= maxLookback; v -= 1) {
      try {
        const candidate = await aiKnowledgeApi.getDocument(doc.id, {
          documentVersion: v,
        });
        if (candidate?.approvalStatus === 'APPROVED') {
          return candidate;
        }
      } catch {
        break;
      }
    }
    return null;
  }, []);

  const handleOpenReview = async (docOrSummary) => {
    setReviewError(null);
    const loaded =
      docOrSummary?.text !== undefined && docOrSummary?.ownerRef !== undefined
        ? docOrSummary
        : await loadDocumentDetail(docOrSummary.id, docOrSummary.documentVersion);
    if (!loaded) return;
    if (loaded.review?.canReview !== true) {
      toast.error('Bạn không có quyền kiểm duyệt tài liệu này.');
      return;
    }
    const prevApproved = await findPreviousApprovedVersion(loaded);
    setPreviousApprovedDoc(prevApproved);
    setReviewTarget(loaded);
    setReviewDialogOpen(true);
  };

  const handleVersionConflictRefetch = async (docId) => {
    await fetchTabList(activeTab);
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

    try {
      let saved;
      if (isCreate) {
        saved = await aiKnowledgeApi.createDocument(normalizedPayload, key);
        toast.success('Đã tạo bản nháp nguồn tri thức.');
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
      await fetchTabList(activeTab);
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
    try {
      const updated = await aiKnowledgeApi.submitVersion(
        detail.id,
        detail.documentVersion,
        { expectedVersion: detail.version },
        key
      );
      clearActionKey(actionTag);
      setDetail(updated);
      toast.success('Đã gửi tài liệu vào hàng đợi duyệt.');
      await fetchTabList(activeTab);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
      toast.error(mapped.message);
      if (mapped.shouldRefetch) {
        await handleVersionConflictRefetch(detail.id);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmReview = async ({ decision, reason }) => {
    if (!reviewTarget) return;
    const actionTag = `review:${reviewTarget.id}:${reviewTarget.documentVersion}:${reviewTarget.version}`;
    const key = getActionKey(actionTag);
    setBusyAction('review');
    setReviewError(null);
    try {
      const updated = await aiKnowledgeApi.reviewVersion(
        reviewTarget.id,
        reviewTarget.documentVersion,
        { expectedVersion: reviewTarget.version, decision, reason },
        key
      );
      clearActionKey(actionTag);
      setReviewDialogOpen(false);
      setReviewTarget(null);
      setPreviousApprovedDoc(null);
      if (detail?.id === updated?.id) {
        setDetail(updated);
      }
      toast.success(
        decision === 'APPROVE'
          ? 'Đã phê duyệt phiên bản tài liệu.'
          : 'Đã từ chối phiên bản tài liệu.'
      );
      await fetchTabList(activeTab);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
      setReviewError(mapped);
      if (mapped.shouldRefetch) {
        await handleVersionConflictRefetch(reviewTarget.id);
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
      await fetchTabList(activeTab);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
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
      await fetchTabList(activeTab);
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
    try {
      await aiKnowledgeApi.deleteDocument(detail.id, detail.version);
      setDeleteConfirmOpen(false);
      setDetail(null);
      setSelectedId(null);
      toast.success('Đã xóa tài liệu và thu hồi quyền truy xuất.');
      await fetchTabList(activeTab);
    } catch (err) {
      const mapped = mapKnowledgeError(err);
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

  const currentPage = activeTab === 'platform' ? platformPage : reviewPage;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-indigo-600" aria-hidden="true" />
            <span>Nguồn tri thức AI</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tạo, kiểm duyệt, kích hoạt và thu hồi tài liệu tri thức nền tảng cho Prestige Planner AI.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'platform' && (
            <button
              type="button"
              onClick={() => {
                clearActionKey('createDocument');
                setFormError(null);
                setFormMode('create');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tạo nguồn mới</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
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
            fetchTabList(activeTab);
          }}
          onClose={() => setActiveJob(null)}
        />
      )}

      {/* Create / New Version Form Modal */}
      {formMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="knowledge-form-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 id="knowledge-form-modal-title" className="text-base font-bold text-slate-900">
                {formMode === 'create'
                  ? 'Tạo nguồn tri thức nền tảng mới'
                  : `Tạo phiên bản mới cho "${detail?.title}"`}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setFormMode(null);
                  setFormError(null);
                }}
                aria-label="Đóng biểu mẫu"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto p-6">
              <DocumentForm
                key={
                  formMode === 'create'
                    ? 'create-form'
                    : `new-version-${detail?.id}-${detail?.documentVersion}`
                }
                mode={formMode}
                initialValues={formMode === 'newVersion' ? detail : null}
                defaultScope="PLATFORM_PUBLIC"
                submitting={busyAction === 'create' || busyAction === 'newVersion'}
                serverError={formError}
                onSubmit={handleCreateOrVersionSubmit}
                onCancel={() => {
                  setFormMode(null);
                  setFormError(null);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      {currentPage.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{currentPage.error}</span>
        </div>
      )}

      {currentPage.loading ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-12 text-center shadow-sm">
          <div className="h-8 w-8 mx-auto animate-spin rounded-full border-3 border-indigo-500/20 border-t-indigo-600 mb-3" />
          <p className="text-xs font-semibold text-slate-500">Đang tải danh sách nguồn tri thức...</p>
        </div>
      ) : currentPage.items.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-8 sm:p-12 shadow-sm text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-4 shadow-xs">
            {activeTab === 'platform' ? (
              <Globe className="w-8 h-8" aria-hidden="true" />
            ) : (
              <ClipboardCheck className="w-8 h-8" aria-hidden="true" />
            )}
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            {activeTab === 'platform'
              ? 'Chưa có nguồn tri thức nền tảng nào'
              : 'Hàng đợi duyệt hiện đang trống'}
          </h3>
          <p className="mt-2 text-xs sm:text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
            {activeTab === 'platform'
              ? 'Tạo các tài liệu tri thức nền tảng để huấn luyện trợ lý AI giải đáp thông tin chung, quy chế sàn và chính sách hoạt động cho người dùng toàn hệ thống.'
              : 'Hiện không có tài liệu tri thức nào đang chờ phê duyệt. Khi Ban Tổ Chức gửi tài liệu công khai mới hoặc phiên bản cập nhật, yêu cầu duyệt sẽ hiển thị tại đây.'}
          </p>

          {activeTab === 'platform' && (
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left max-w-3xl mx-auto border-t border-slate-100 pt-6">
              <button
                type="button"
                onClick={() => {
                  clearActionKey('createDocument');
                  setFormError(null);
                  setFormMode('create');
                }}
                className="rounded-xl border border-slate-100 bg-slate-50/50 p-4 hover:border-indigo-100 hover:bg-indigo-50/30 transition text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-xs mb-1">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Quy chế &amp; Điều khoản sàn</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Nguyên tắc hoạt động của sàn, bảo mật thông tin và trách nhiệm giữa người tham dự và Ban Tổ Chức.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearActionKey('createDocument');
                  setFormError(null);
                  setFormMode('create');
                }}
                className="rounded-xl border border-slate-100 bg-slate-50/50 p-4 hover:border-indigo-100 hover:bg-indigo-50/30 transition text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-xs mb-1">
                  <HelpCircle className="w-4 h-4" />
                  <span>FAQ &amp; Hướng dẫn người dùng</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Hướng dẫn đăng ký tài khoản, phương thức thanh toán, hoàn vé và xử lý sự cố thường gặp.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearActionKey('createDocument');
                  setFormError(null);
                  setFormMode('create');
                }}
                className="rounded-xl border border-slate-100 bg-slate-50/50 p-4 hover:border-indigo-100 hover:bg-indigo-50/30 transition text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-xs mb-1">
                  <FileText className="w-4 h-4" />
                  <span>Tiêu chuẩn Ban Tổ Chức</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Quy định đăng tải sự kiện, tiêu chuẩn kiểm duyệt nội dung, mức phí hoa hồng và biểu mẫu hợp đồng.
                </p>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Main Split View: List + Detail */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Document List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="space-y-2.5">
              {currentPage.items.map((item) => {
                const isSelected = selectedId === item.id;
                const actions = getAllowedVersionActions(item);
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
                        {item.eventId ? ` • Event: ${item.eventId}` : ''}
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

                    {activeTab === 'review' && actions.canReview && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleOpenReview(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Xem &amp; Duyệt</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {currentPage.hasMore && (
                <button
                  type="button"
                  disabled={currentPage.loadingMore}
                  onClick={() =>
                    fetchTabList(activeTab, {
                      cursor: currentPage.nextCursor,
                      append: true,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  {currentPage.loadingMore ? 'Đang tải thêm...' : 'Tải thêm'}
                </button>
              )}
            </div>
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
                    <span className="text-slate-500">Event ID: </span>
                    <span className="font-mono font-semibold text-slate-800">
                      {detail.eventId}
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
                    {formatDateTime(detail.effectiveFrom)}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="text-slate-500">Hiệu lực đến: </span>
                  <span className="font-medium text-slate-800">
                    {formatDateTime(detail.effectiveTo)}
                  </span>
                </div>
              </div>

              {/* Version Actions */}
              <VersionActions
                document={detail}
                busyAction={busyAction}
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
                  setFormMode('newVersion');
                }}
                onOpenReview={() => handleOpenReview(detail)}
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

      {/* Review Dialog */}
      <ReviewDialog
        key={reviewTarget ? `${reviewTarget.id}-${reviewTarget.documentVersion}` : 'closed'}
        open={reviewDialogOpen}
        document={reviewTarget}
        previousApprovedDocument={previousApprovedDoc}
        submitting={busyAction === 'review'}
        serverError={reviewError}
        onConfirmReview={handleConfirmReview}
        onClose={() => {
          setReviewDialogOpen(false);
          setReviewTarget(null);
          setPreviousApprovedDoc(null);
          setReviewError(null);
        }}
      />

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
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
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

export default AdminKnowledgePage;
