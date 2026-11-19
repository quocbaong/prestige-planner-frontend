import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  AlertTriangle,
  X,
  RefreshCw,
} from 'lucide-react';
import { aiKnowledgeApi } from '@/services/core/aiService.js';
import {
  JOB_STATUS_META,
  computeJobPollDelayMs,
  isTerminalJobStatus,
  mapKnowledgeError,
} from './knowledgeState.js';

export function JobStatus({
  jobId,
  initialJob = null,
  fetchJob = (id) => aiKnowledgeApi.getJob(id),
  onTerminal,
  onClose,
}) {
  const [pollState, setPollState] = useState(() => ({
    jobId,
    job: initialJob,
    error: null,
  }));
  const [isVisible, setIsVisible] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );

  const fetchJobRef = useRef(fetchJob);
  const onTerminalRef = useRef(onTerminal);
  const terminalNotifiedJobIdRef = useRef(null);

  useEffect(() => {
    fetchJobRef.current = fetchJob;
  }, [fetchJob]);

  useEffect(() => {
    onTerminalRef.current = onTerminal;
  }, [onTerminal]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const handleVisibility = () => {
      setIsVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const job = pollState.jobId === jobId ? pollState.job : initialJob;
  const error = pollState.jobId === jobId ? pollState.error : null;
  const currentStatus = job?.status;
  const terminal = isTerminalJobStatus(currentStatus);

  useEffect(() => {
    if (!jobId || terminal || !isVisible) {
      return undefined;
    }

    let cancelled = false;
    let timer = null;
    let attempt = 0;

    const poll = async () => {
      if (cancelled) return;
      try {
        const nextJob = await fetchJobRef.current(jobId);
        if (cancelled) return;
        setPollState({ jobId, job: nextJob, error: null });

        if (isTerminalJobStatus(nextJob?.status)) {
          if (terminalNotifiedJobIdRef.current !== jobId) {
            terminalNotifiedJobIdRef.current = jobId;
            onTerminalRef.current?.(nextJob);
          }
          return;
        }
      } catch (err) {
        if (cancelled) return;
        const mapped = mapKnowledgeError(err);
        setPollState((prev) => ({
          jobId,
          job: prev.jobId === jobId ? prev.job : initialJob,
          error: mapped,
        }));
        if (mapped.httpStatus === 403 || mapped.httpStatus === 404) {
          return;
        }
      }

      if (cancelled) return;
      const delay = computeJobPollDelayMs(attempt);
      attempt += 1;
      timer = setTimeout(poll, delay);
    };

    timer = setTimeout(poll, computeJobPollDelayMs(0));

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [jobId, terminal, isVisible, initialJob]);

  if (!jobId) return null;

  const status = job?.status || 'QUEUED';
  const meta = JOB_STATUS_META[status] || { label: status, tone: 'slate' };

  const Icon =
    status === 'READY' || status === 'SUCCEEDED' || status === 'COMPLETED'
      ? CheckCircle2
      : status === 'FAILED'
      ? AlertTriangle
      : status === 'PROCESSING' || status === 'RUNNING'
      ? Loader2
      : Clock;

  const toneClass =
    meta.tone === 'emerald'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : meta.tone === 'rose'
      ? 'border-rose-200 bg-rose-50 text-rose-900'
      : meta.tone === 'indigo'
      ? 'border-indigo-200 bg-indigo-50 text-indigo-900'
      : meta.tone === 'amber'
      ? 'border-amber-200 bg-amber-50 text-amber-900'
      : 'border-slate-200 bg-slate-50 text-slate-900';

  return (
    <div
      className={`rounded-xl border px-4 py-3 text-xs ${toneClass}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 mt-0.5 shrink-0 ${
              status === 'PROCESSING' || status === 'RUNNING' ? 'animate-spin' : ''
            }`}
            aria-hidden="true"
          />
          <div className="space-y-1 min-w-0">
            <div className="font-semibold flex flex-wrap items-center gap-2">
              <span>Tác vụ lập chỉ mục: {meta.label}</span>
              {!terminal && !isVisible && (
                <span className="inline-flex items-center gap-1 text-[11px] font-normal opacity-80">
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  Tạm dừng khi ẩn tab
                </span>
              )}
            </div>
            <p className="text-[11px] opacity-85 break-all">
              Job ID: {jobId}
              {job?.documentVersion ? ` • Phiên bản v${job.documentVersion}` : ''}
            </p>
            {job?.errorCode && (
              <p className="text-[11px] font-medium text-rose-800">
                Mã lỗi: {job.errorCode}
              </p>
            )}
            {error?.message && (
              <p className="text-[11px] font-medium text-rose-800">{error.message}</p>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Ẩn trạng thái tác vụ"
            className="rounded p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export default JobStatus;
