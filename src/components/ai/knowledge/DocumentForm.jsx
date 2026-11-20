import React, { useState } from 'react';
import { AlertCircle, Info, Save, X } from 'lucide-react';
import {
  KNOWLEDGE_SOURCE_TYPES,
  KNOWLEDGE_SCOPES,
  KNOWLEDGE_LOCALES,
  SOURCE_TYPE_LABELS,
  SCOPE_LABELS,
  LOCALE_LABELS,
  utcIsoToLocalInput,
  validateDocumentForm,
} from './knowledgeState.js';

function buildInitialState(initialValues, { defaultSourceType, defaultScope, defaultEventId }) {
  return {
    title: initialValues?.title ?? '',
    sourceType: initialValues?.sourceType ?? defaultSourceType ?? 'PLATFORM_FAQ',
    scope: initialValues?.scope ?? defaultScope ?? 'PLATFORM_PUBLIC',
    eventId: initialValues?.eventId ?? defaultEventId ?? '',
    locale: initialValues?.locale ?? 'vi-VN',
    effectiveFrom: utcIsoToLocalInput(initialValues?.effectiveFrom),
    effectiveTo: utcIsoToLocalInput(initialValues?.effectiveTo),
    text: initialValues?.text ?? '',
  };
}

export function DocumentForm({
  mode = 'create',
  initialValues = null,
  allowedSourceTypes = KNOWLEDGE_SOURCE_TYPES,
  allowedScopes = KNOWLEDGE_SCOPES,
  defaultSourceType = 'PLATFORM_FAQ',
  defaultScope = 'PLATFORM_PUBLIC',
  defaultEventId = '',
  eventOptions = null,
  submitting = false,
  serverError = null,
  onSubmit,
  onCancel,
}) {
  const isCreate = mode === 'create';
  const [values, setValues] = useState(() =>
    buildInitialState(initialValues, { defaultSourceType, defaultScope, defaultEventId })
  );
  const [fieldErrors, setFieldErrors] = useState({});

  const updateField = (field, value) => {
    setValues((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'scope' && value === 'PLATFORM_PUBLIC') {
        next.eventId = '';
      }
      return next;
    });
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;

    const result = validateDocumentForm(values, { mode });
    if (!result.valid) {
      setFieldErrors(result.errors);
      return;
    }

    setFieldErrors({});
    onSubmit?.(result.normalized);
  };

  const showEventId = isCreate && values.scope !== 'PLATFORM_PUBLIC';

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {serverError?.message && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>{serverError.message}</span>
        </div>
      )}

      <div>
        <label htmlFor="doc-title" className="block text-xs font-semibold text-slate-700 mb-1">
          Tiêu đề <span className="text-rose-600">*</span>
        </label>
        <input
          id="doc-title"
          type="text"
          maxLength={255}
          value={values.title}
          onChange={(e) => updateField('title', e.target.value)}
          placeholder="Nhập tiêu đề tài liệu (1–255 ký tự)"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        <div className="mt-1 flex justify-between text-[11px] text-slate-500">
          <span className="text-rose-600">{fieldErrors.title || ''}</span>
          <span>{values.title.length}/255</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="doc-source-type" className="block text-xs font-semibold text-slate-700 mb-1">
            Loại nguồn <span className="text-rose-600">*</span>
          </label>
          <select
            id="doc-source-type"
            disabled={!isCreate}
            value={values.sourceType}
            onChange={(e) => updateField('sourceType', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-indigo-500 focus:outline-none"
          >
            {(isCreate ? allowedSourceTypes : KNOWLEDGE_SOURCE_TYPES).map((type) => (
              <option key={type} value={type}>
                {SOURCE_TYPE_LABELS[type] || type}
              </option>
            ))}
          </select>
          {fieldErrors.sourceType && (
            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.sourceType}</p>
          )}
        </div>

        <div>
          <label htmlFor="doc-scope" className="block text-xs font-semibold text-slate-700 mb-1">
            Phạm vi hiển thị <span className="text-rose-600">*</span>
          </label>
          <select
            id="doc-scope"
            disabled={!isCreate}
            value={values.scope}
            onChange={(e) => updateField('scope', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-indigo-500 focus:outline-none"
          >
            {(isCreate ? allowedScopes : KNOWLEDGE_SCOPES).map((sc) => (
              <option key={sc} value={sc}>
                {SCOPE_LABELS[sc] || sc}
              </option>
            ))}
          </select>
          {fieldErrors.scope && (
            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.scope}</p>
          )}
        </div>
      </div>

      {isCreate && values.scope === 'EVENT_PUBLIC' && (
        <div className="flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-900">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-indigo-600" aria-hidden="true" />
          <span>
            Nguồn <strong>EVENT_PUBLIC</strong> sau khi gửi sẽ chuyển sang trạng thái{' '}
            <strong>Chờ duyệt</strong> để Admin kiểm duyệt trước khi kích hoạt cho Attendee.
          </span>
        </div>
      )}

      {isCreate && values.scope === 'EVENT_OWNER_ONLY' && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            Nguồn <strong>EVENT_OWNER_ONLY</strong> được máy chủ tự động duyệt khi gửi và{' '}
            <strong>không bao giờ dùng để trả lời Attendee trong MVP</strong> (chỉ dành cho chủ sự kiện).
          </span>
        </div>
      )}

      {!isCreate && (
        <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
          <span>
            Phạm vi hiển thị và Sự kiện không thể thay đổi sau khi tạo. Nếu muốn thay đổi phạm vi hiển thị,
            vui lòng tạo một nguồn tri thức mới (cần Admin duyệt nếu là nguồn công khai).
          </span>
        </div>
      )}

      {showEventId && (
        <div>
          <label htmlFor="doc-event-id" className="block text-xs font-semibold text-slate-700 mb-1">
            {Array.isArray(eventOptions) ? 'Sự kiện' : 'Event ID'}{' '}
            <span className="text-rose-600">*</span>
          </label>
          {Array.isArray(eventOptions) ? (
            <select
              id="doc-event-id"
              value={values.eventId}
              onChange={(e) => updateField('eventId', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">-- Chọn sự kiện của bạn --</option>
              {eventOptions.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title || ev.name || ev.id}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="doc-event-id"
              type="text"
              value={values.eventId}
              onChange={(e) => updateField('eventId', e.target.value)}
              placeholder="Nhập UUID hoặc mã sự kiện"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          )}
          {fieldErrors.eventId && (
            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.eventId}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="doc-locale" className="block text-xs font-semibold text-slate-700 mb-1">
            Ngôn ngữ <span className="text-rose-600">*</span>
          </label>
          <select
            id="doc-locale"
            value={values.locale}
            onChange={(e) => updateField('locale', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          >
            {KNOWLEDGE_LOCALES.map((loc) => (
              <option key={loc} value={loc}>
                {LOCALE_LABELS[loc] || loc}
              </option>
            ))}
          </select>
          {fieldErrors.locale && (
            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.locale}</p>
          )}
        </div>

        <div>
          <label htmlFor="doc-effective-from" className="block text-xs font-semibold text-slate-700 mb-1">
            Hiệu lực từ (giờ địa phương)
          </label>
          <input
            id="doc-effective-from"
            type="datetime-local"
            value={values.effectiveFrom}
            onChange={(e) => updateField('effectiveFrom', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          {fieldErrors.effectiveFrom && (
            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.effectiveFrom}</p>
          )}
        </div>

        <div>
          <label htmlFor="doc-effective-to" className="block text-xs font-semibold text-slate-700 mb-1">
            Hiệu lực đến (giờ địa phương)
          </label>
          <input
            id="doc-effective-to"
            type="datetime-local"
            value={values.effectiveTo}
            onChange={(e) => updateField('effectiveTo', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          {fieldErrors.effectiveTo && (
            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.effectiveTo}</p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="doc-text" className="block text-xs font-semibold text-slate-700 mb-1">
          Nội dung văn bản thuần (UTF-8 / Markdown, không xem trước HTML){' '}
          <span className="text-rose-600">*</span>
        </label>
        <textarea
          id="doc-text"
          rows={10}
          maxLength={100000}
          value={values.text}
          onChange={(e) => updateField('text', e.target.value)}
          placeholder="Nhập nội dung chính sách hoặc FAQ dạng văn bản thuần..."
          className="w-full rounded-none border border-slate-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        <div className="mt-1 flex justify-between text-[11px] text-slate-500">
          <span className="text-rose-600">{fieldErrors.text || ''}</span>
          <span>{values.text.length.toLocaleString('vi-VN')}/100.000</span>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hủy</span>
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {submitting
              ? 'Đang lưu...'
              : isCreate
              ? 'Tạo bản nháp'
              : 'Lưu phiên bản mới'}
          </span>
        </button>
      </div>
    </form>
  );
}

export default DocumentForm;
