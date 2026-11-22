export const KYC_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const KYC_ALLOWED_MIME_TYPES = Object.freeze([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

const VALID_TARGET_ROLES = new Set(['ORGANIZER', 'VENDOR']);
const VALID_ENTITY_TYPES = new Set(['BUSINESS', 'HOUSEHOLD', 'INDIVIDUAL']);
const TAX_CODE_REGEX = /^\d{10}(-\d{3})?$/;
const BANK_ACCOUNT_REGEX = /^\d{6,30}$/;

function isBlank(value) {
  return typeof value !== 'string' || value.trim().length === 0;
}

export function normalizeName(value) {
  if (value === undefined || value === null) {
    return '';
  }
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function validateTaxCodeField(entityType, taxCode, errors) {
  const hasTaxCode = !isBlank(taxCode);
  if (entityType === 'INDIVIDUAL') {
    if (hasTaxCode) {
      errors.taxCode = 'Cá nhân không cần nhập mã số thuế';
    }
    return;
  }

  if (!hasTaxCode) {
    errors.taxCode = entityType === 'BUSINESS'
      ? 'Doanh nghiệp bắt buộc phải nhập mã số thuế'
      : 'Hộ kinh doanh bắt buộc phải nhập mã số thuế';
    return;
  }

  if (!TAX_CODE_REGEX.test(taxCode.trim())) {
    errors.taxCode = 'Mã số thuế phải gồm 10 chữ số hoặc 10 chữ số kèm -3 chữ số';
  }
}

function validateBankAccountMatch(entityType, { legalName, representativeName, bankAccountName }, errors) {
  if (isBlank(bankAccountName)) {
    return;
  }

  const normalizedBankName = normalizeName(bankAccountName);
  const normalizedLegalName = normalizeName(legalName);

  if (entityType === 'BUSINESS') {
    if (normalizedLegalName && normalizedBankName !== normalizedLegalName) {
      errors.bankAccountName = 'Tên chủ tài khoản ngân hàng của doanh nghiệp phải trùng với tên công ty';
    }
    return;
  }

  if (entityType === 'HOUSEHOLD') {
    const normalizedRepName = normalizeName(representativeName);
    const matchesLegal = Boolean(normalizedLegalName) && normalizedBankName === normalizedLegalName;
    const matchesRep = Boolean(normalizedRepName) && normalizedBankName === normalizedRepName;
    if ((normalizedLegalName || normalizedRepName) && !matchesLegal && !matchesRep) {
      errors.bankAccountName = 'Tên chủ tài khoản ngân hàng của hộ kinh doanh phải trùng với tên hộ kinh doanh hoặc tên chủ hộ';
    }
    return;
  }

  if (entityType === 'INDIVIDUAL') {
    if (normalizedLegalName && normalizedBankName !== normalizedLegalName) {
      errors.bankAccountName = 'Tên chủ tài khoản ngân hàng của cá nhân phải trùng với họ và tên đăng ký';
    }
  }
}

export function validateUpgradeForm(form = {}) {
  const errors = {};
  const data = form && typeof form === 'object' ? form : {};

  if (!VALID_TARGET_ROLES.has(data.targetRole)) {
    errors.targetRole = 'Vui lòng chọn vai trò muốn nâng cấp';
  }

  if (!VALID_ENTITY_TYPES.has(data.entityType)) {
    errors.entityType = 'Vui lòng chọn loại chủ thể pháp lý';
  }

  if (isBlank(data.legalName)) {
    errors.legalName = 'Vui lòng nhập tên pháp lý hoặc họ và tên';
  }

  if (isBlank(data.phone)) {
    errors.phone = 'Vui lòng nhập số điện thoại';
  }

  if (isBlank(data.address)) {
    errors.address = 'Vui lòng nhập địa chỉ';
  }

  if (isBlank(data.bankName)) {
    errors.bankName = 'Vui lòng nhập tên ngân hàng';
  }

  if (isBlank(data.bankAccountNumber)) {
    errors.bankAccountNumber = 'Vui lòng nhập số tài khoản ngân hàng';
  } else if (!BANK_ACCOUNT_REGEX.test(data.bankAccountNumber.trim())) {
    errors.bankAccountNumber = 'Số tài khoản ngân hàng phải gồm từ 6 đến 30 chữ số';
  }

  if (isBlank(data.bankAccountName)) {
    errors.bankAccountName = 'Vui lòng nhập tên chủ tài khoản ngân hàng';
  }

  if (VALID_ENTITY_TYPES.has(data.entityType)) {
    validateTaxCodeField(data.entityType, data.taxCode, errors);

    if ((data.entityType === 'BUSINESS' || data.entityType === 'HOUSEHOLD') && isBlank(data.representativeName)) {
      errors.representativeName = data.entityType === 'BUSINESS'
        ? 'Doanh nghiệp bắt buộc phải nhập tên người đại diện theo pháp luật'
        : 'Hộ kinh doanh bắt buộc phải nhập tên chủ hộ kinh doanh';
    }

    validateBankAccountMatch(data.entityType, data, errors);
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateKycFile(file, { required = true } = {}) {
  if (!file) {
    if (!required) {
      return { valid: true, error: null };
    }
    return {
      valid: false,
      error: 'Vui lòng tải lên tài liệu xác minh (PDF, JPG hoặc PNG)',
    };
  }

  if (!KYC_ALLOWED_MIME_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Chỉ chấp nhận tệp định dạng PDF, JPG hoặc PNG',
    };
  }

  if (typeof file.size !== 'number' || file.size <= 0) {
    return {
      valid: false,
      error: 'Tệp tài liệu không hợp lệ hoặc đang rỗng',
    };
  }

  if (file.size > KYC_MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: 'Dung lượng tệp không được vượt quá 10MB',
    };
  }

  return { valid: true, error: null };
}
