
const express = require('express');
const DiscountCode = require('../models/DiscountCode');

const {
  CODE_PATTERN,
  validateDiscount
} = require('../services/discountService');

const router = express.Router();

// Kiểm tra mã để hiển thị số tiền giảm trước checkout
router.post('/', async (req, res, next) => {
  try {
    const code = String(req.body?.code || '')
      .trim()
      .toUpperCase();

    const subtotal = Number(req.body?.subtotal);

    if (!CODE_PATTERN.test(code)) {
      return res.json({
        valid: false,
        message: 'Mã cần từ 5–20 ký tự.'
      });
    }

    if (!Number.isSafeInteger(subtotal) || subtotal <= 0) {
      return res.json({
        valid: false,
        message: 'Tiền hàng không hợp lệ.'
      });
    }

    const discount = await DiscountCode.findById(code).lean();

    const result = validateDiscount(
      discount,
      subtotal
    );

    if (!result.valid) {
      return res.json(result);
    }

    return res.json({
      valid: true,
      amount: result.amount,
      message:
        `Mã hợp lệ, giảm ` +
        `${result.amount.toLocaleString('vi-VN')}đ.`
    });

  } catch (error) {
    next(error);
  }
});

module.exports = router;
