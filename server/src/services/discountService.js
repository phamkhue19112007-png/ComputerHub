
const CODE_PATTERN = /^[A-Z0-9]{5,20}$/;

// Tính số tiền được giảm
function calculateDiscount(discount, subtotal) {
  if (
    !Number.isSafeInteger(subtotal) ||
    subtotal < 0
  ) {
    return 0;
  }

  const raw = discount.discountType === 'percentage'
    ? Math.round(subtotal * Number(discount.value) / 100)
    : Number(discount.value);

  const cap = Number(discount.maxDiscountAmount || 0);

  return Math.max(
    0,
    Math.min(
      subtotal,
      cap > 0 ? Math.min(raw, cap) : raw
    )
  );
}

// Kiểm tra mã có được sử dụng không
function validateDiscount(discount, subtotal, now = new Date()) {
  if (
    !discount ||
    !discount.isActive ||
    discount.isDeleted === true
  ) {
    return {
      valid: false,
      message: 'Mã không tồn tại hoặc đang bị khóa.'
    };
  }

  if (discount.startsAt && new Date(discount.startsAt) > now) {
    return {
      valid: false,
      message: 'Mã chưa tới giờ bắt đầu.'
    };
  }

  if (discount.endsAt && new Date(discount.endsAt) <= now) {
    return {
      valid: false,
      message: 'Mã đã hết hạn.'
    };
  }

  if (
    Number(discount.usedCount || 0) >=
    Number(discount.usageLimit)
  ) {
    return {
      valid: false,
      message: 'Mã đã hết lượt sử dụng.'
    };
  }

  if (!Number.isSafeInteger(subtotal) || subtotal <= 0) {
    return {
      valid: false,
      message: 'Giỏ hàng chưa hợp lệ.'
    };
  }

  if (subtotal < Number(discount.minOrderAmount || 0)) {
    return {
      valid: false,
      message: 'Đơn hàng chưa đạt giá trị tối thiểu.'
    };
  }

  if (
    !['percentage', 'fixed'].includes(discount.discountType) ||
    !Number.isFinite(discount.value) ||
    discount.value <= 0 ||
    (
      discount.discountType === 'percentage' &&
      discount.value > 100
    )
  ) {
    return {
      valid: false,
      message: 'Mức giảm không hợp lệ.'
    };
  }

  return {
    valid: true,
    amount: calculateDiscount(discount, subtotal)
  };
}

// Điều kiện trừ lượt dùng an toàn trong MongoDB
function activeDiscountFilter(code, subtotal, now = new Date()) {
  return {
    _id: code,
    code,
    isActive: true,
    isDeleted: { $ne: true },

    $and: [
      {
        $or: [
          { minOrderAmount: null },
          { minOrderAmount: { $lte: subtotal } }
        ]
      },
      {
        $or: [
          { startsAt: null },
          { startsAt: { $lte: now } }
        ]
      },
      {
        $or: [
          { endsAt: null },
          { endsAt: { $gt: now } }
        ]
      }
    ],

    $expr: {
      $lt: ['$usedCount', '$usageLimit']
    }
  };
}

module.exports = {
  CODE_PATTERN,
  calculateDiscount,
  validateDiscount,
  activeDiscountFilter
};
