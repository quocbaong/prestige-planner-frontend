export function localizeValidation(event) {
  const input = event.target;
  if (typeof input.setCustomValidity !== 'function') return;
  // Clear the previous custom error before reading the native constraints again.
  input.setCustomValidity('');
  const validity = input.validity;
  let message = '';
  if (validity.badInput) message = 'Vui lòng nhập một số hợp lệ.';
  else if (validity.valueMissing) message = 'Vui lòng điền thông tin này.';
  else if (validity.typeMismatch) {
    message = input.type === 'email'
      ? 'Vui lòng nhập địa chỉ email hợp lệ.'
      : 'Vui lòng nhập địa chỉ URL hợp lệ (ví dụ: https://example.com).';
  } else if (validity.rangeUnderflow) message = `Giá trị phải lớn hơn hoặc bằng ${input.min}.`;
  else if (validity.rangeOverflow) message = `Giá trị phải nhỏ hơn hoặc bằng ${input.max}.`;
  else if (validity.stepMismatch) {
    message = input.step === '1' || !input.step
      ? 'Vui lòng nhập số nguyên.'
      : `Vui lòng nhập giá trị theo bước ${input.step}, bắt đầu từ ${input.min || '0'}.`;
  } else if (validity.tooShort) message = `Vui lòng nhập ít nhất ${input.minLength} ký tự.`;
  else if (validity.tooLong) message = `Vui lòng nhập tối đa ${input.maxLength} ký tự.`;
  else if (!validity.valid) message = 'Thông tin chưa đúng định dạng. Vui lòng kiểm tra lại.';
  input.setCustomValidity(message);
}

export function clearValidation(event) {
  event.target.setCustomValidity?.('');
}
