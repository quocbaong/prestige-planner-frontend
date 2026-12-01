import test from 'node:test';
import assert from 'node:assert/strict';
import { clearValidation, localizeValidation } from './formValidation.js';

function field(validity, attributes = {}) {
  return {
    validity: { valid: false, ...validity },
    message: '',
    ...attributes,
    setCustomValidity(message) { this.message = message; },
  };
}

test('admin numeric limits and steps have Vietnamese messages', () => {
  for (const [validity, attributes, expected] of [
    [{ rangeOverflow: true }, { max: '10' }, 'Giá trị phải nhỏ hơn hoặc bằng 10.'],
    [{ rangeUnderflow: true }, { min: '1' }, 'Giá trị phải lớn hơn hoặc bằng 1.'],
    [{ stepMismatch: true }, { step: '1' }, 'Vui lòng nhập số nguyên.'],
    [{ stepMismatch: true }, { step: '0.5', min: '0' }, 'Vui lòng nhập giá trị theo bước 0.5, bắt đầu từ 0.'],
    [{ badInput: true }, {}, 'Vui lòng nhập một số hợp lệ.'],
  ]) {
    const target = field(validity, attributes);
    localizeValidation({ target });
    assert.equal(target.message, expected);
  }
});

test('required fields, email and URL errors are localized', () => {
  for (const [validity, attributes, expected] of [
    [{ valueMissing: true }, {}, 'Vui lòng điền thông tin này.'],
    [{ typeMismatch: true }, { type: 'email' }, 'Vui lòng nhập địa chỉ email hợp lệ.'],
    [{ typeMismatch: true }, { type: 'url' }, 'Vui lòng nhập địa chỉ URL hợp lệ (ví dụ: https://example.com).'],
  ]) {
    const target = field(validity, attributes);
    localizeValidation({ target });
    assert.equal(target.message, expected);
  }
});

test('editing clears stale errors so a corrected value can be submitted', () => {
  const target = field({ rangeOverflow: true }, { max: '10' });
  localizeValidation({ target });
  assert.notEqual(target.message, '');
  clearValidation({ target });
  assert.equal(target.message, '');
  target.validity = { valid: true };
  localizeValidation({ target });
  assert.equal(target.message, '');
});

test('delegated handlers ignore elements without constraint validation', () => {
  clearValidation({ target: {} });
  localizeValidation({ target: {} });
});
