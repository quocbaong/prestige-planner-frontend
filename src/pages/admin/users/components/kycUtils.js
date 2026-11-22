export function normalizeName(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .trim()
    .toUpperCase()
    .replace(/\u0110/g, 'D')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/\s+/g, ' ');
}

export function formatFileSize(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) {
    return 'Không rõ';
  }
  const size = Number(bytes);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(value) {
  if (!value) return 'Chưa có';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa có';
  return date.toLocaleString('vi-VN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getApiErrorMessage(error, fallback) {
  return (
    error?.apiError?.message ||
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
  );
}

export const ENTITY_TYPE_LABELS = {
  BUSINESS: 'Doanh nghiệp',
  HOUSEHOLD: 'Hộ kinh doanh',
  INDIVIDUAL: 'Cá nhân',
};

export const TARGET_ROLE_LABELS = {
  ORGANIZER: 'Nhà tổ chức (ORGANIZER)',
  VENDOR: 'Đối tác dịch vụ (VENDOR)',
};

export const ROLE_LABELS = {
  ...TARGET_ROLE_LABELS,
  ATTENDEE: 'Khách tham dự (ATTENDEE)',
  ADMIN: 'Quản trị viên (ADMIN)',
};

export function extractConflictBlockers(error) {
  const status = error?.apiError?.status || error?.response?.status;
  if (status !== 409) return null;
  const blockers =
    error?.apiError?.details?.blockers ||
    error?.response?.data?.details?.blockers ||
    error?.response?.data?.blockers;
  return Array.isArray(blockers) && blockers.length > 0 ? blockers : null;
}

export const UPGRADE_STATUS_META = {
  PENDING: {
    label: 'Chờ duyệt',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  APPROVING: {
    label: 'Đang xử lý',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500 animate-pulse',
  },
  APPROVED: {
    label: 'Đã duyệt',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  REJECTED: {
    label: 'Đã từ chối',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  WITHDRAWN: {
    label: 'Đã rút',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};
