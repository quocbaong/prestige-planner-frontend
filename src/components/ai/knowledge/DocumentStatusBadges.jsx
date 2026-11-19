import React from 'react';
import {
  CheckCircle2,
  Clock,
  FileEdit,
  XCircle,
  Ban,
  Database,
  Loader2,
  AlertTriangle,
  Radio,
} from 'lucide-react';
import { APPROVAL_STATUS_META, INDEX_STATUS_META } from './knowledgeState.js';

const TONE_CLASSES = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  zinc: 'bg-zinc-100 text-zinc-700 border-zinc-200',
};

const APPROVAL_ICONS = {
  DRAFT: FileEdit,
  PENDING_REVIEW: Clock,
  APPROVED: CheckCircle2,
  REJECTED: XCircle,
  WITHDRAWN: Ban,
};

const INDEX_ICONS = {
  NOT_INDEXED: Database,
  QUEUED: Clock,
  PROCESSING: Loader2,
  READY: CheckCircle2,
  FAILED: AlertTriangle,
};

export function DocumentStatusBadges({
  approvalStatus,
  indexStatus,
  isActive,
  compact = false,
}) {
  const approvalMeta = APPROVAL_STATUS_META[approvalStatus] || {
    label: approvalStatus || 'Không rõ',
    tone: 'slate',
  };
  const indexMeta = INDEX_STATUS_META[indexStatus] || {
    label: indexStatus || 'Không rõ',
    tone: 'slate',
  };

  const ApprovalIcon = APPROVAL_ICONS[approvalStatus] || FileEdit;
  const IndexIcon = INDEX_ICONS[indexStatus] || Database;

  const sizeClass = compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Trạng thái tài liệu">
      <span
        className={`inline-flex items-center gap-1 rounded-full border font-medium ${sizeClass} ${
          TONE_CLASSES[approvalMeta.tone] || TONE_CLASSES.slate
        }`}
      >
        <ApprovalIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Duyệt: {approvalMeta.label}</span>
      </span>

      <span
        className={`inline-flex items-center gap-1 rounded-full border font-medium ${sizeClass} ${
          TONE_CLASSES[indexMeta.tone] || TONE_CLASSES.slate
        }`}
      >
        <IndexIcon
          className={`w-3.5 h-3.5 shrink-0 ${
            indexStatus === 'PROCESSING' ? 'animate-spin' : ''
          }`}
          aria-hidden="true"
        />
        <span>Chỉ mục: {indexMeta.label}</span>
      </span>

      <span
        className={`inline-flex items-center gap-1 rounded-full border font-medium ${sizeClass} ${
          isActive
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-slate-100 text-slate-600 border-slate-200'
        }`}
      >
        <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{isActive ? 'Đang hoạt động (ACTIVE)' : 'Chưa kích hoạt (INACTIVE)'}</span>
      </span>
    </div>
  );
}

export default DocumentStatusBadges;
