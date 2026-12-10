export function validateFullName(value: string) {
  return value.trim() ? undefined : 'Vui lòng nhập họ tên.';
}

export function validatePasswordChange(oldPassword: string, newPassword: string, confirmation: string) {
  return {
    oldPassword: oldPassword.trim() ? undefined : 'Vui lòng nhập mật khẩu hiện tại.',
    newPassword: newPassword.length < 6 || newPassword.length > 100
      ? 'Mật khẩu mới cần từ 6 đến 100 ký tự.'
      : newPassword === oldPassword ? 'Mật khẩu mới phải khác mật khẩu hiện tại.' : undefined,
    confirmation: confirmation === newPassword ? undefined : 'Mật khẩu xác nhận chưa khớp.',
  };
}
