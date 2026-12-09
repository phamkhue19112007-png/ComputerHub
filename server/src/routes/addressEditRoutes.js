
const express = require('express');
const mongoose = require('mongoose');

const {
  randomBytes,
  timingSafeEqual
} = require('node:crypto');

const User = require('../models/User');
const Address = require('../models/Address');
const { addressInput } = require('../services/addressRules');

const router = express.Router();

// Tạo token khi khách mở Profile
router.use((req, res, next) => {
  if (
    req.session?.user?.id &&
    !req.session.addressEditCsrf
  ) {
    req.session.addressEditCsrf =
      randomBytes(24).toString('hex');
  }

  res.locals.addressEditCsrf =
    req.session?.addressEditCsrf || '';

  next();
});

// Chỉnh sửa địa chỉ thuộc tài khoản hiện tại
router.post('/addresses/:id/edit', async (req, res, next) => {
  try {
    const userId = req.session?.user?.id;

    if (
      !userId ||
      !mongoose.isValidObjectId(userId)
    ) {
      return res.status(401).send(
        'Vui lòng đăng nhập.'
      );
    }

    const active = await User.exists({
      _id: userId,
      isActive: true
    });

    if (!active) {
      return res.status(403).send(
        'Tài khoản không hoạt động.'
      );
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).send(
        'Mã địa chỉ không hợp lệ.'
      );
    }

    const expected = req.session?.addressEditCsrf || '';
    const received = String(req.body?._addr_token || '');

    if (
      !expected ||
      expected.length !== received.length ||
      !timingSafeEqual(
        Buffer.from(expected),
        Buffer.from(received)
      )
    ) {
      return res.status(403).send(
        'Phiên bảo mật không hợp lệ.'
      );
    }

    let fields;

    try {
      fields = addressInput(req.body);
    } catch (error) {
      return res.status(400).send(error.message);
    }

    const label = String(req.body?.label || 'Nhà')
      .trim()
      .slice(0, 50);

    const updated = await Address.findOneAndUpdate(
      {
        _id: req.params.id,
        user: userId
      },
      {
        $set: {
          ...fields,
          label
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!updated) {
      return res.status(404).send(
        'Không tìm thấy địa chỉ của bạn.'
      );
    }

    return res.redirect(303, '/profile');

  } catch (error) {
    next(error);
  }
});

module.exports = router;
