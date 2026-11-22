import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KYC_MAX_FILE_SIZE_BYTES,
  normalizeName,
  validateUpgradeForm,
  validateKycFile,
} from './upgradeRequestValidation.js';

function baseForm(overrides = {}) {
  return {
    targetRole: 'ORGANIZER',
    entityType: 'BUSINESS',
    legalName: 'Công ty TNHH Đông Á',
    taxCode: '0123456789',
    representativeName: 'Nguyễn Văn Đạt',
    phone: '0901234567',
    address: '123 Nguyễn Huệ, Quận 1, TP.HCM',
    bankName: 'Vietcombank',
    bankAccountNumber: '1234567890',
    bankAccountName: 'CONG TY TNHH DONG A',
    ...overrides,
  };
}

test('normalizeName trims, upper-cases, strips Vietnamese diacritics including Đ/đ, and collapses spaces', () => {
  assert.equal(
    normalizeName('  Công ty   TNHH   Đông Á  '),
    'CONG TY TNHH DONG A'
  );
  assert.equal(
    normalizeName('Nguyễn   Thị   đào'),
    'NGUYEN THI DAO'
  );
  assert.equal(normalizeName(''), '');
  assert.equal(normalizeName(null), '');
});

test('BUSINESS validation requires taxCode, representativeName, and bankAccountName == legalName', () => {
  const valid10 = validateUpgradeForm(baseForm());
  assert.equal(valid10.valid, true);
  assert.deepEqual(valid10.errors, {});

  const valid13 = validateUpgradeForm(baseForm({ taxCode: '0123456789-001' }));
  assert.equal(valid13.valid, true);

  const missingTaxAndRep = validateUpgradeForm(baseForm({ taxCode: '', representativeName: '  ' }));
  assert.equal(missingTaxAndRep.valid, false);
  assert.ok(missingTaxAndRep.errors.taxCode);
  assert.ok(missingTaxAndRep.errors.representativeName);

  const mismatchBank = validateUpgradeForm(baseForm({ bankAccountName: 'Nguyễn Văn Đạt' }));
  assert.equal(mismatchBank.valid, false);
  assert.ok(mismatchBank.errors.bankAccountName);
});

test('HOUSEHOLD validation allows bankAccountName matching legalName or representativeName', () => {
  const matchLegal = validateUpgradeForm(baseForm({
    entityType: 'HOUSEHOLD',
    legalName: 'Hộ Kinh Doanh Ánh Dương',
    representativeName: 'Trần Minh Quân',
    bankAccountName: 'HO KINH DOANH ANH DUONG',
  }));
  assert.equal(matchLegal.valid, true);

  const matchRep = validateUpgradeForm(baseForm({
    entityType: 'HOUSEHOLD',
    legalName: 'Hộ Kinh Doanh Ánh Dương',
    representativeName: 'Trần Minh Quân',
    bankAccountName: 'TRAN MINH QUAN',
  }));
  assert.equal(matchRep.valid, true);

  const matchNeither = validateUpgradeForm(baseForm({
    entityType: 'HOUSEHOLD',
    legalName: 'Hộ Kinh Doanh Ánh Dương',
    representativeName: 'Trần Minh Quân',
    bankAccountName: 'NGUYEN VAN B',
  }));
  assert.equal(matchNeither.valid, false);
  assert.ok(matchNeither.errors.bankAccountName);
});

test('INDIVIDUAL validation forbids taxCode and requires bankAccountName == legalName', () => {
  const valid = validateUpgradeForm(baseForm({
    targetRole: 'VENDOR',
    entityType: 'INDIVIDUAL',
    legalName: 'Lê Hoàng Nam',
    taxCode: '',
    representativeName: '',
    bankAccountName: 'LE HOANG NAM',
  }));
  assert.equal(valid.valid, true);

  const withTax = validateUpgradeForm(baseForm({
    entityType: 'INDIVIDUAL',
    legalName: 'Lê Hoàng Nam',
    taxCode: '0123456789',
    representativeName: '',
    bankAccountName: 'LE HOANG NAM',
  }));
  assert.equal(withTax.valid, false);
  assert.ok(withTax.errors.taxCode);

  const mismatch = validateUpgradeForm(baseForm({
    entityType: 'INDIVIDUAL',
    legalName: 'Lê Hoàng Nam',
    taxCode: '',
    representativeName: '',
    bankAccountName: 'NGUYEN VAN A',
  }));
  assert.equal(mismatch.valid, false);
  assert.ok(mismatch.errors.bankAccountName);
});

test('taxCode and bankAccountNumber regex rules are enforced', () => {
  for (const badTax of ['123456789', '12345678901', '0123456789-01', '012345678A']) {
    const res = validateUpgradeForm(baseForm({ taxCode: badTax }));
    assert.equal(res.valid, false, `Expected taxCode ${badTax} to fail`);
    assert.ok(res.errors.taxCode);
  }

  for (const goodAcc of ['123456', '123456789012345678901234567890']) {
    const res = validateUpgradeForm(baseForm({ bankAccountNumber: goodAcc }));
    assert.equal(res.valid, true, `Expected bankAccountNumber ${goodAcc} to pass`);
  }

  for (const badAcc of ['12345', '1234567890123456789012345678901', '12345A']) {
    const res = validateUpgradeForm(baseForm({ bankAccountNumber: badAcc }));
    assert.equal(res.valid, false, `Expected bankAccountNumber ${badAcc} to fail`);
    assert.ok(res.errors.bankAccountNumber);
  }
});

test('validateKycFile enforces PDF/JPG/PNG and max 10MB', () => {
  assert.equal(validateKycFile(null).valid, false);
  assert.equal(validateKycFile(null, { required: false }).valid, true);

  assert.equal(validateKycFile({ type: 'application/pdf', size: 1024 }).valid, true);
  assert.equal(validateKycFile({ type: 'image/jpeg', size: KYC_MAX_FILE_SIZE_BYTES }).valid, true);
  assert.equal(validateKycFile({ type: 'image/png', size: 500 }).valid, true);

  assert.equal(validateKycFile({ type: 'image/webp', size: 500 }).valid, false);
  assert.equal(validateKycFile({ type: 'application/pdf', size: 0 }).valid, false);
  assert.equal(validateKycFile({ type: 'application/pdf', size: KYC_MAX_FILE_SIZE_BYTES + 1 }).valid, false);
});
