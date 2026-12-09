
const express = require('express');
const mongoose = require('mongoose');

const User = require('../models/User');
const Order = require('../models/Order');
const Product = require('../models/Product');
const ProductVariant = require('../models/ProductVariant');
const DiscountCode = require('../models/DiscountCode');
const LoyaltyTransaction = require('../models/LoyaltyTransaction');

const {
  awardLoyaltyPointsForOrder,
  reverseLoyaltyForOrder
} = require('../services/loyaltyService');

const router = express.Router();

// Bọc lỗi để API trả JSON
const handle = fn => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    console.error('[ORDER ERROR]', error);

    res.status(error.status || 500).json({
      success: false,
      message: error.status
        ? error.message
        : 'Có lỗi khi xử lý đơn hàng.'
    });
  }
};

function conflict(message) {
  const error = new Error(message);
  error.status = 409;
  throw error;
}

async function withTransaction(fn) {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(
      () => fn(session)
    );
  } finally {
    await session.endSession();
  }
}

// Khách xem điểm của chính mình
router.get('/my/loyalty', handle(async (req, res) => {
  const userId = req.session?.user?.id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Vui lòng đăng nhập.'
    });
  }

  const user = await User.findById(userId)
    .select('loyaltyPoints loyaltyDebtPoints');

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy tài khoản.'
    });
  }

  const history = await LoyaltyTransaction.find({
    userId: String(userId)
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return res.json({
    success: true,
    points: user.loyaltyPoints || 0,
    debtPoints: user.loyaltyDebtPoints || 0,
    history
  });
}));

// Tất cả route bên dưới chỉ dành cho admin
router.use(async (req, res, next) => {
  try {
    const userId = req.session?.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Vui lòng đăng nhập.'
      });
    }


const admin = await User.exists({
  _id: userId,
  role: "admin",
  isActive: true,
  deletedAt: null
});


    if (!admin) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền quản lý đơn.'
      });
    }

    next();
  } catch (error) {
    next(error);
  }
});

// Trang quản lý đơn hàng
router.get('/manage', handle(async (req, res) => {
  const orders = await Order.find({})
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('user', 'fullName email')
    .lean();

  return res.render('admin/order-manager', {
    orders
  });
}));

// Kiểm tra mã đơn trong URL
router.param('id', (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: 'Mã đơn không hợp lệ.'
    });
  }

  next();
});




// Xác nhận đơn




router.post('/:id/confirm', handle(async (req, res) => {
  const order = await Order.findOneAndUpdate(
    {
      _id: req.params.id,
      status: 'pending'
    },
    {
      $set: { status: 'confirmed' }
    },
    { new: true }
  );

  if (!order) {
    return conflict('Đơn không còn chờ xác nhận.');
  }

  res.json({
    success: true,
    status: order.status
  });
}));





// Xác nhận thực sự đã nhận tiền
router.post('/:id/paid', handle(async (req, res) => {
  const order = await Order.findOneAndUpdate(
   
   
   
{
  _id: req.params.id,
  status: { $in: ['pending', 'confirmed', 'shipping'] },
  paymentStatus: 'unpaid',
  paymentMethod: 'cod'
},



    {
      
      
    $set: {
  paymentStatus: "paid",
  paidAt: new Date()
}
   
   
    },
    { new: true }
  );

  if (!order) {
    return conflict('Đơn không đủ điều kiện xác nhận tiền.');
  }

  res.json({
    success: true,
    paymentStatus: order.paymentStatus
  });
}));

// Chuyển đơn sang đang giao
router.post('/:id/ship', handle(async (req, res) => {
  const order = await Order.findOneAndUpdate(
    {
      _id: req.params.id,
      status: 'confirmed',
      $or: [
        { paymentMethod: 'cod' },
        { paymentStatus: 'paid' }
      ]
    },
    {
      $set: { status: 'shipping' }
    },
    { new: true }
  );

  if (!order) {
    return conflict(
      'Đơn chưa xác nhận hoặc chuyển khoản chưa thanh toán.'
    );
  }

  res.json({ success: true, status: order.status });
}));

// Hoàn tất đơn và cộng điểm trong transaction
router.post('/:id/complete', handle(async (req, res) => {
  const points = await withTransaction(async session => {
    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        status: 'shipping',
        paymentStatus: 'paid'
      },
      {
        $set: { status: 'completed' }
      },
      {
        new: true,
        session
      }
    );

    if (!order) {
      return conflict(
        'Đơn chưa giao xong, chưa thanh toán hoặc đã hoàn tất.'
      );
    }

    return awardLoyaltyPointsForOrder(
      order._id,
      session
    );
  });

  res.json({
    success: true,
    status: 'completed',
    pointsEarned: points
  });
}));


// Trả lại tồn kho khi đơn chưa giao
async function restoreStock(order, session) {
  for (const item of order.items) {
    const quantity = Number(item.quantity);

    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    ) {
      throw new Error(
        "Số lượng hoàn kho không hợp lệ."
      );
    }

    const hasVariant = Boolean(item.variantId);

    const Model = hasVariant
      ? ProductVariant
      : Product;

    const filter = hasVariant
      ? {
          _id: item.variantId,
          productId: String(item.product)
        }
      : {
          _id: item.product
        };

    const result = await Model.updateOne(
      filter,
      {
        $inc: {
          stock: quantity
        }
      },
      { session }
    );

    if (result.modifiedCount !== 1) {
      throw new Error(
        "Không thể hoàn lại tồn kho sản phẩm."
      );
    }
  }
}


// Trả lượt dùng mã giảm giá
async function restoreDiscount(order, session) {
  if (!order.discountCode) return;

  await DiscountCode.updateOne(
    {
      code: order.discountCode,
      usedCount: { $gt: 0 }
    },
    {
      $inc: { usedCount: -1 }
    },
    { session }
  );
}

// Hủy đơn chưa thanh toán, chưa giao
router.post('/:id/cancel', handle(async (req, res) => {
  await withTransaction(async session => {
    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $in: ['pending', 'confirmed'] },
        paymentStatus: 'unpaid',
         payosOrderCode: null
      },
      { $set: { status: 'cancelled' } },
      { new: true, session },
     
    );

    if (!order) {
      return conflict('Đơn không đủ điều kiện hủy.');
    }

    await restoreStock(order, session);
    await restoreDiscount(order, session);
    await reverseLoyaltyForOrder(order, session);
  });

  res.json({
    success: true,
    message: 'Đã hủy đơn và xử lý hoàn điểm.'
  });
}));

// Ghi nhận tiền đã được hoàn thật

router.post('/:id/refund', handle(async (req, res) => {
  await withTransaction(async session => {

    // Lấy trạng thái đơn trước khi hoàn tiền
    const original = await Order.findOne({
      _id: req.params.id,
      status: {
        $in: ['pending', 'confirmed', 'shipping', 'completed']
      },
      paymentStatus: 'paid'
    }).session(session);

    if (!original) {
      return conflict('Đơn không đủ điều kiện hoàn tiền.');
    }

    const previousStatus = original.status;

    // Ghi nhận đơn đã được hoàn tiền
    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        status: previousStatus,
        paymentStatus: 'paid'
      },
      {
      
      
     $set: {
  status: "cancelled",
  paymentStatus: "refunded",
  refundedAt: new Date()
}
     
     
      },
      {
        new: true,
        session
      }
    );

    if (!order) {
      return conflict('Trạng thái đơn đã thay đổi.');
    }

    // Chỉ hoàn tồn kho khi hàng chưa giao
    if (['pending', 'confirmed'].includes(previousStatus)) {
      await restoreStock(order, session);
    }

    // Xử lý lượt mã giảm giá và điểm
    await restoreDiscount(order, session);
    await reverseLoyaltyForOrder(order, session);

  });

  res.json({
    success: true,
    message: 'Đã ghi nhận hoàn tiền và xử lý điểm.'
  });
}));


module.exports = router;
