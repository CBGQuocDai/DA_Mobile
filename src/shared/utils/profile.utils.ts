const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 100;

export function getPasswordError(password: string, fieldLabel = 'Mật khẩu') {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH)
    return `${fieldLabel} phải từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự.`;
  if (!/\p{Ll}/u.test(password) || !/\p{Lu}/u.test(password) || !/\d/.test(password))
    return `${fieldLabel} phải có chữ thường, chữ hoa và chữ số.`;
  return undefined;
}

export function validateFullName(value: string) {
  return value.trim() ? undefined : 'Vui lòng nhập họ tên.';
}

export function validatePasswordChange(oldPassword: string, newPassword: string, confirmation: string) {
  const passwordError = getPasswordError(newPassword, 'Mật khẩu mới');
  return {
    oldPassword: oldPassword.trim() ? undefined : 'Vui lòng nhập mật khẩu hiện tại.',
    newPassword: passwordError
      ?? (newPassword === oldPassword ? 'Mật khẩu mới phải khác mật khẩu hiện tại.' : undefined),
    confirmation: confirmation === newPassword ? undefined : 'Mật khẩu xác nhận chưa khớp.',
  };
}
