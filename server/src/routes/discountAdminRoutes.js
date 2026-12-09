
const express = require('express');
const { randomBytes, timingSafeEqual } = require('node:crypto');

const User = require('../models/User');
const Order = require('../models/Order');
const DiscountCode = require('../models/DiscountCode');

const { CODE_PATTERN } = require('../services/discountService');

const router = express.Router();

// 1. Chỉ admin đang hoạt động mới được quản lý
router.use(async (req, res, next) => {
  try {
    const userId = req.session?.user?.id;

    if (!userId) {
      return res.status(401).send('Vui lòng đăng nhập Admin.');
    }


const allowed = await User.exists({
  _id: userId,
  role: "admin",
  isActive: true,
  deletedAt: null
});


    if (!allowed) {
      return res.status(403).send('Không có quyền quản lý mã.');
    }

    next();
  } catch (error) {
    next(error);
  }
});

// 2. Kiểm tra token chống yêu cầu giả mạo
function requireToken(req, res, next) {
  const expected = req.session?.discountAdminToken;
  const received = req.get('X-Discount-CSRF');

  if (
    !expected ||
    !received ||
    expected.length !== received.length ||
    !timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(received)
    )
  ) {
    return res.status(403).json({
      success: false,
      message: 'Phiên bảo mật không hợp lệ. Tải lại trang.'
    });
  }

  next();
}

// 3. Đọc ngày giờ do trình duyệt gửi
function optionalDate(value) {
  if (value === '' || value == null) return null;

  if (
    typeof value !== 'string' ||
    !/Z$|[+-]\d\d:\d\d$/.test(value)
  ) {
    throw new Error('Thời gian cần có múi giờ.');
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error('Ngày giờ không hợp lệ.');
  }

  return date;
}

function safeInt(value, name, min, max) {
  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < min ||
    number > max
  ) {
    throw new Error(`${name} phải từ ${min} đến ${max}.`);
  }

  return number;
}

// 4. Kiểm tra dữ liệu Admin nhập
function parseFields(body, usedCount = 0) {
  const discountType = String(body.discountType || '');

  if (!['percentage', 'fixed'].includes(discountType)) {
    throw new Error('Loại giảm giá không hợp lệ.');
  }

  const value = Number(body.value);

  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    (
      discountType === 'percentage' &&
      (
        value > 100 ||
        Math.round(value * 100) !== value * 100
      )
    ) ||
    (
      discountType === 'fixed' &&
      !Number.isSafeInteger(value)
    )
  ) {
    throw new Error('Giá trị giảm không hợp lệ.');
  }

  const usageLimit = safeInt(
    body.usageLimit,
    'Giới hạn lượt',
    1,
    1000000
  );

  if (usageLimit < usedCount) {
    throw new Error(
      'Không thể đặt giới hạn thấp hơn số lượt đã dùng.'
    );
  }

  const startsAt = optionalDate(body.startsAt);
  const endsAt = optionalDate(body.endsAt);

  if (startsAt && endsAt && startsAt >= endsAt) {
    throw new Error(
      'Ngày kết thúc phải sau ngày bắt đầu.'
    );
  }

  return {
    discountType,
    value,
    discountValue: value,
    usageLimit,

    kind: ['normal', 'special'].includes(body.kind)
      ? body.kind
      : 'normal',

    startsAt,
    endsAt,

    minOrderAmount: safeInt(
      body.minOrderAmount,
      'Đơn tối thiểu',
      0,
      1000000000000
    ),

    maxDiscountAmount: safeInt(
      body.maxDiscountAmount,
      'Giảm tối đa',
      0,
      1000000000000
    )
  };
}

// 5. Trả thông báo lỗi dễ hiểu
function respondError(res, error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'Mã đã tồn tại.'
    });
  }

  if (
    error.name === 'ValidationError' ||
    /không hợp lệ|phải từ|Không thể đặt|Ngày kết thúc|Thời gian/.test(
      error.message || ''
    )
  ) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  console.error('[DISCOUNT ADMIN]', error);

  return res.status(500).json({
    success: false,
    message: 'Lỗi hệ thống.'
  });
}

// 6. Hiển thị danh sách mã trong giao diện Admin
router.get('/', async (req, res, next) => {
  try {
    if (!req.session.discountAdminToken) {
      req.session.discountAdminToken =
        randomBytes(24).toString('hex');
    }

    const discounts = await DiscountCode.find({
      isDeleted: { $ne: true }
    })
      .sort({ createdAt: -1 })
      .lean();

    res.render('admin/discounts', {
      discounts,
      discountAdminToken: req.session.discountAdminToken
    });
  } catch (error) {
    next(error);
  }
});

// 7. Lấy thông tin một mã để sửa
router.get('/api/:code', async (req, res, next) => {
  try {
    const discount = await DiscountCode.findOne({
      _id: req.params.code,
      isDeleted: { $ne: true }
    }).lean();

    if (!discount) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy mã.'
      });
    }

    res.json({ success: true, discount });
  } catch (error) {
    next(error);
  }
});

// 8. Xem những đơn đã sử dụng mã
router.get('/api/:code/orders', async (req, res, next) => {
  try {
    const orders = await Order.find({
      discountCode: req.params.code
    })
      .select('_id createdAt status totalAmount discountAmount')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({
      success: true,
      countShown: orders.length,
      orders
    });
  } catch (error) {
    next(error);
  }
});

// 9. Tạo mã mới
router.post('/api', requireToken, async (req, res) => {
  try {
    const code = String(req.body?.code || '')
      .trim()
      .toUpperCase();

    if (!CODE_PATTERN.test(code)) {
      throw new Error(
        'Mã không hợp lệ: cần 5–20 ký tự A–Z, 0–9.'
      );
    }

    const fields = parseFields(req.body);

    await DiscountCode.create({
      _id: code,
      code,
      ...fields,
      usedCount: 0,
      isActive: true,
      isDeleted: false
    });

    res.status(201).json({
      success: true,
      message: 'Đã tạo mã.'
    });
  } catch (error) {
    respondError(res, error);
  }
});

// 10. Sửa mã, giữ nguyên số lượt đã dùng
router.put('/api/:code', requireToken, async (req, res) => {
  try {
    const discount = await DiscountCode.findOne({
      _id: req.params.code,
      isDeleted: { $ne: true }
    });

    if (!discount) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy mã.'
      });
    }

    const fields = parseFields(
      req.body,
      discount.usedCount
    );

    const updated = await DiscountCode.findOneAndUpdate(
      {
        _id: discount._id,
        usedCount: { $lte: fields.usageLimit },
        isDeleted: { $ne: true }
      },
      { $set: fields },
      {
        new: true,
        runValidators: true
      }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: 'Lượt dùng đã đổi, hãy tải lại.'
      });
    }

    res.json({
      success: true,
      message: 'Đã cập nhật.'
    });
  } catch (error) {
    respondError(res, error);
  }
});

// 11. Bật hoặc tắt mã
router.patch(
  '/api/:code/status',
  requireToken,
  async (req, res) => {
    try {
      if (typeof req.body?.isActive !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'Trạng thái không hợp lệ.'
        });
      }

      const discount = await DiscountCode.findOneAndUpdate(
        {
          _id: req.params.code,
          isDeleted: { $ne: true }
        },
        {
          $set: {
            isActive: req.body.isActive
          }
        },
        { new: true }
      );

      if (!discount) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy mã.'
        });
      }

      res.json({ success: true });
    } catch (error) {
      respondError(res, error);
    }
  }
);

// 12. Xóa mềm, không xóa lịch sử đơn hàng
router.delete(
  '/api/:code',
  requireToken,
  async (req, res) => {
    try {
      const discount = await DiscountCode.findOneAndUpdate(
        {
          _id: req.params.code,
          isDeleted: { $ne: true }
        },
        {
          $set: {
            isActive: false,
            isDeleted: true
          }
        },
        { new: true }
      );

      if (!discount) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy mã.'
        });
      }

      res.json({ success: true });
    } catch (error) {
      respondError(res, error);
    }
  }
);

module.exports = router;
