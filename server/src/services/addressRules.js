
function tidy(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function addressInput(body = {}) {
  const recipientName = tidy(
    body.recipientName ??
    body.recipient_name ??
    body.full_name
  );

  const phone = tidy(body.phone)
    .replace(/[.\s-]/g, '');

  const addressLine = tidy(
    body.addressLine ??
    body.address_line ??
    body.address
  );

  const province = tidy(body.province);
  const ward = tidy(body.ward);
  const district = tidy(body.district);

  if (
    recipientName.length < 2 ||
    recipientName.length > 100
  ) {
    throw new Error('Tên người nhận không hợp lệ.');
  }

  if (!/^(0\d{9}|\+84\d{9})$/.test(phone)) {
    throw new Error('Số điện thoại không hợp lệ.');
  }

  if (
    addressLine.length < 10 ||
    addressLine.length > 500
  ) {
    throw new Error('Địa chỉ phải từ 10–500 ký tự.');
  }

  if (
    province.length < 2 ||
    province.length > 100
  ) {
    throw new Error('Vui lòng nhập tỉnh/thành phố.');
  }

  return {
    recipientName,
    phone,
    addressLine,
    province,
    ward,
    district
  };
}

module.exports = { addressInput };
