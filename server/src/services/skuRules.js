
const { randomBytes } = require('node:crypto');

function skuCode(value, prefix = 'V') {
  const input = String(value ?? '')
    .trim()
    .toUpperCase();

  const generated =
    `${prefix}-${randomBytes(8).toString('hex').toUpperCase()}`;

  const sku = input || generated;

  if (!/^[A-Z0-9][A-Z0-9._-]{2,39}$/.test(sku)) {
    throw new Error(
      'SKU phải dài 3–40 ký tự, chỉ gồm A-Z, 0-9, dấu chấm, _ hoặc -.'
    );
  }

  return sku;
}

function moneyInteger(value, name = 'Giá') {
  const number = Number(value);

  if (
    value === '' ||
    value == null ||
    !Number.isSafeInteger(number) ||
    number < 0 ||
    number > 1000000000000
  ) {
    throw new Error(`${name} không hợp lệ.`);
  }

  return number;
}

function stockInteger(value) {
  const number = Number(value);

  if (
    value === '' ||
    value == null ||
    !Number.isSafeInteger(number) ||
    number < 0 ||
    number > 1000000
  ) {
    throw new Error('Tồn kho phải từ 0 đến 1.000.000.');
  }

  return number;
}

function variantFields(body = {}) {
  const variantName = String(body.variantName || '').trim();

  if (
    variantName.length < 2 ||
    variantName.length > 100
  ) {
    throw new Error(
      'Tên biến thể phải dài 2–100 ký tự.'
    );
  }

  const attributes = {};

  for (const key of [
    'color',
    'memory',
    'storage',
    'size'
  ]) {
    attributes[key] = String(body[key] || '')
      .trim()
      .slice(0, 80);
  }

  return {
    variantName,
    price: moneyInteger(body.price),
    stock: stockInteger(body.stock),
    attributes
  };
}

module.exports = {
  skuCode,
  variantFields
};
