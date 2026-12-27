const express = require('express');

const mongoose = require('mongoose');

const {
  isPayOSReady
} = require('../services/payosService');

const Cart = require('../models/Cart');

const Order = require('../models/Order');

const DiscountCode = require('../models/DiscountCode');

const {
  CODE_PATTERN,
  validateDiscount,
  activeDiscountFilter
} = require('../services/discountService');

const {
  rememberCheckoutAddress
} = require('../services/addressBookService');


const Product = require('../models/Product');
const ProductVariant = require('../models/ProductVariant');

const User = require('../models/User');
const LoyaltyTransaction = require('../models/LoyaltyTransaction');

const router = express.Router();



async function decreaseStock(item, session) {
  const quantity = Number(item.quantity);

  if (
  !Number.isSafeInteger(quantity) ||
  quantity < 1
) {
  const error = new Error(
    "Số lượng sản phẩm không hợp lệ."
  );

  error.code = "CART_CHANGED";
  throw error;
}

  // Xác định sản phẩm có phiên bản hay không
  const hasVariant = Boolean(item.variantId);

  const Model = hasVariant
    ? ProductVariant
    : Product;

  // Tìm đúng sản phẩm, giá và tồn kho
  const filter = hasVariant
    ? {
        _id: item.variantId,
        productId: String(item.product),
        isActive: true,
        price: item.price,
        stock: { $gte: quantity }
      }
    : {
        _id: item.product,
        isActive: true,
        price: item.price,
        stock: { $gte: quantity }
      };

  const update = {
    $inc: { stock: -quantity }
  };

  if (hasVariant) {
    update.$set = { updatedAt: new Date() };
  }

  const result = await Model.updateOne(
    filter,
    update,
    { session }
  );

  if (result.modifiedCount !== 1) {
    const error = new Error(
      'Giá hoặc tồn kho đã thay đổi. Vui lòng kiểm tra giỏ hàng.'
    );

    error.code = 'CART_CHANGED';
    throw error;
  }
}



// POST /api/checkout
router.post('/', async (req, res, next) => {
  try {

    // 1. Kiểm tra đăng nhập
    const userId = req.session?.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Vui lòng đăng nhập để đặt hàng.'
      });
    }

if (req.body?.confirmed !== true) {
    return res.status(400).json({
        success: false,
        message: 'Bạn chưa xác nhận đặt hàng.'
    });
}
    
const checkoutRequestId =
  req.body?.checkoutRequestId;


if (
  typeof checkoutRequestId !== 'string' ||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(checkoutRequestId)
) {
  return res.status(400).json({
    success: false,
    message: 'Mã xác nhận đơn hàng không hợp lệ.'
  });
}



const previousOrder = await Order.findOne({
  user: userId,
  checkoutRequestId
}).select('_id').lean();

if (previousOrder) {
  return res.json({
    success: true,
    order_number: String(previousOrder._id),
    reused: true
  });
}



    // 2. Tìm giỏ hàng trong MongoDB
    const cart = await Cart.findOne({
      user: userId
    });

    // 3. Kiểm tra giỏ hàng có sản phẩm không
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Giỏ hàng đang trống.'
      });
    }



// 4. Chuẩn bị danh sách sản phẩm cho đơn hàng
const orderItems = [];

for (const cartItem of cart.items) {

  const quantity = Number(cartItem.quantity);

  // Kiểm tra số lượng
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 99
  ) {
    return res.status(400).json({
      success: false,
      message: 'Số lượng sản phẩm không hợp lệ.'
    });
  }

  // 5. Tìm sản phẩm trong MongoDB
  const product = await Product.findOne({
    _id: cartItem.product,
    isActive: true
  });

  if (!product) {
    return res.status(409).json({
      success: false,
      message: 'Có sản phẩm không còn được bán.'
    });
  }

  let price = product.price;
  let stock = product.stock;
  let variantName = 'Bản gốc';

  let sku = product.sku || '';

  // 6. Nếu có phiên bản, kiểm tra phiên bản đó
  if (cartItem.variantId) {

    const variant = await ProductVariant.findOne({
      _id: cartItem.variantId,
      productId: String(product._id),
      isActive: true
    });

    if (!variant) {
      return res.status(409).json({
        success: false,
        message: 'Phiên bản sản phẩm không còn khả dụng.'
      });
    }

    price = variant.price;
    stock = variant.stock;
    variantName = variant.variantName;

    sku = variant.sku || '';

} else {
  // Mua bản gốc:
  // price và stock đang lấy từ product.
  // sku đang lấy từ product.sku.
  // variantId được giữ là null.
}

  // 7. Kiểm tra giá và tồn kho
  if (!Number.isFinite(price) || price < 0) {
    return res.status(409).json({
      success: false,
      message: 'Giá sản phẩm không hợp lệ.'
    });
  }

  if (!Number.isInteger(stock) || quantity > stock) {
    return res.status(409).json({
      success: false,
      message: 'Một sản phẩm không đủ tồn kho.'
    });
  }

  // 8. Chuẩn bị thông tin cho đơn hàng
  orderItems.push({
    product: product._id,
    variantId: cartItem.variantId || null,
    variantName: variantName,
    name: product.name,
    price: price,
    quantity: quantity,
    sku,
  });
}


// 9. Tính tiền hàng
const subtotal = orderItems.reduce(
  (sum, item) => sum + item.price * item.quantity,
  0
);

// 10. Tính thuế 8%
const taxAmount = Math.round(subtotal * 0.08);

// 11. Tính phí vận chuyển
const shippingFee = subtotal >= 20000000 ? 0 : 50000;

// 12. Tính tổng tiền thanh toán
let totalAmount = subtotal + taxAmount + shippingFee;


// Lấy thông tin khách hàng gửi từ trang checkout
const body = req.body || {};//không có khác không làm

const pointsUsed = Number(body.points_used ?? 0);

if (!Number.isSafeInteger(pointsUsed) || pointsUsed < 0) {
  return res.status(400).json({
    success: false,
    message: 'Số điểm sử dụng không hợp lệ.'
  });
}


const readText = (value) => {
  return typeof value === 'string' ? value.trim() : '';
};

const fullName = readText(body.full_name);
const email = readText(body.email).toLowerCase();
const phone = readText(body.phone).replace(/[\s.-]/g, '');
const address = readText(body.address);

const province = readText(body.province);

// Kiểm tra họ tên
if (fullName.length < 2 || fullName.length > 100) {
  return res.status(400).json({
    success: false,
    error: 'Họ tên người nhận không hợp lệ.'
  });
}

// Kiểm tra email
if (
  email.length > 254 ||
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
) {
  return res.status(400).json({
    success: false,
    error: 'Email không hợp lệ.'
  });
}

// Kiểm tra số điện thoại
if (!/^(0\d{9}|\+84\d{9})$/.test(phone)) {
  return res.status(400).json({
    success: false,
    error: 'Số điện thoại không hợp lệ.'
  });
}

// Kiểm tra địa chỉ
if (address.length < 10 || address.length > 500) {
  return res.status(400).json({
    success: false,
    error: 'Địa chỉ giao hàng phải có từ 10 đến 500 ký tự.'
  });
}

if (province.length < 2 || province.length > 100) {
  return res.status(400).json({
    success: false,
    error: 'Tỉnh/thành phố không hợp lệ.'
  });
}




// Chuyển phương thức thanh toán về giá trị của MongoDB
const paymentMethods = {
  COD: 'cod',
  'Bank Transfer': 'bank_transfer'
};

const paymentMethod = paymentMethods[readText(body.payment_method)];

if (!paymentMethod) {
  return res.status(400).json({
    success: false,
    error: 'Phương thức thanh toán không hợp lệ.'
  });
}


if (paymentMethod === 'bank_transfer') {
  const publicUrl = String(process.env.APP_BASE_URL || '');

  if (
    !isPayOSReady() ||
    !/^https:\/\//i.test(publicUrl)
  ) {
    return res.status(503).json({
      success: false,
      message:
        'Thanh toán QR chưa được kích hoạt. ' +
        'Vui lòng chọn COD hoặc thử lại sau.'
    });
  }
}



const discountCode = readText(body.discount_code).toUpperCase();

let discountAmount = 0;




if (discountCode) {
  if (!CODE_PATTERN.test(discountCode)) {
    return res.status(400).json({
      success: false,
      message: 'Mã giảm giá không hợp lệ.'
    });
  }

  const discount = await DiscountCode
    .findById(discountCode)
    .lean();

  const result = validateDiscount(
    discount,
    subtotal
  );

  if (!result.valid) {
    return res.status(400).json({
      success: false,
      message: result.message
    });
  }

  discountAmount = result.amount;

  totalAmount = Math.max(
    0,
    subtotal + taxAmount + shippingFee - discountAmount
  );
}




if (
  req.body.discount_expected_amount !== undefined &&
  Number(req.body.discount_expected_amount) !== discountAmount
) {
  return res.status(409).json({
    success: false,
    message:
      'Mức giảm đã thay đổi. Vui lòng kiểm tra lại mã.'
  });
}




const shippingAddress = {
  recipientName: fullName,
  phone: phone,
  addressLine: address,
  province,
};



const orderCandidate = new Order({
  user: userId,
  checkoutRequestId: checkoutRequestId,

  customerEmail: email,

  items: orderItems,

  subtotal: subtotal,
  taxAmount: taxAmount,
 
  shippingFee: shippingFee,
  totalAmount: totalAmount,

  discountAmount: discountAmount,
  discountCode: discountCode || null,


  status: 'pending',
  paymentMethod: paymentMethod,
  paymentStatus: 'unpaid',

  shippingAddress: shippingAddress
});

// Kiểm tra dữ liệu theo model Order
// Chưa lưu vào MongoDB
await orderCandidate.validate();

let orderId = null;
let reusedExisting = false;

const session = await mongoose.startSession();

let cartCountInTransaction = 0;

try {
  await session.withTransaction(async () => {

orderId = null;
reusedExisting = false;
cartCountInTransaction = 0;

const activeAccount = await User.exists({
  _id: userId,
  isActive: true,
  deletedAt: null
}).session(session);

if (!activeAccount) {
  const error = new Error(
    "Tài khoản không còn hoạt động."
  );

  error.code = "CART_CHANGED";
  throw error;
}
    
const repeated = await Order.findOne({
  checkoutRequestId
}).session(session);

if (repeated) {
  if (String(repeated.user) !== String(userId)) {
    const error = new Error('Mã đặt hàng đã được sử dụng.');
    error.code = 'DUPLICATE_REQUEST';
    throw error;
  }

  orderId = String(repeated._id);
  reusedExisting = true;
  return;
}



    const freshCart = await Cart.findOne({
      user: userId
    }).session(session);

    if (!freshCart || freshCart.items.length === 0) {
      const error = new Error('Giỏ hàng đã trống hoặc thay đổi.');
      error.code = 'CART_CHANGED';
      throw error;
    }

    cartCountInTransaction = freshCart.items.reduce(
      (sum, item) => sum + item.quantity,
      0
    );


    
const cartUnchanged =
  freshCart.items.length === orderItems.length &&
  freshCart.items.every((cartItem, index) => {
    const preparedItem = orderItems[index];

    return (
      preparedItem &&
      String(cartItem.product) === String(preparedItem.product) &&
      String(cartItem.variantId || '') ===
        String(preparedItem.variantId || '') &&
      Number(cartItem.quantity) === Number(preparedItem.quantity)
    );
  });



if (!cartUnchanged) {
  const error = new Error(
    'Giỏ hàng đã thay đổi. Vui lòng tải lại trước khi đặt hàng.'
  );
  error.code = 'CART_CHANGED';
  throw error;
}



for (const item of orderItems) {

  // Đọc lại sản phẩm trong transaction
  const product = await Product.findOne({
    _id: item.product,
    isActive: true
  }).session(session);

  if (!product) {
    const error = new Error('Sản phẩm không còn được bán.');
    error.code = 'CART_CHANGED';
    throw error;
  }

  let currentPrice = product.price;
  let currentStock = product.stock;

  // Kiểm tra phiên bản nếu có
  if (item.variantId) {
    const variant = await ProductVariant.findOne({
      _id: item.variantId,
      productId: String(product._id),
      isActive: true
    }).session(session);

    if (!variant) {
      const error = new Error('Phiên bản không còn khả dụng.');
      error.code = 'CART_CHANGED';
      throw error;
    }

    currentPrice = variant.price;
    currentStock = variant.stock;

} else {
  // Đơn mua bản gốc.
  // currentPrice và currentStock đang lấy từ Product.
  // Tiếp tục kiểm tra giá và tồn kho bên dưới.
}

  // Kiểm tra giá hiện tại
  if (!Number.isFinite(currentPrice) ||
      currentPrice < 0 ||
      currentPrice !== item.price) {
    const error = new Error('Giá sản phẩm đã thay đổi.');
    error.code = 'CART_CHANGED';
    throw error;
  }

  // Kiểm tra tồn kho hiện tại
  if (!Number.isInteger(currentStock) ||
      currentStock < item.quantity) {
    const error = new Error('Sản phẩm không đủ tồn kho.');
    error.code = 'CART_CHANGED';
    throw error;
  }
}



// Trừ tồn kho cho từng sản phẩm
for (const item of orderItems) {
  await decreaseStock(item, session);
}






if (discountCode) {
  const now = new Date();

  const updatedDiscount =
    await DiscountCode.findOneAndUpdate(
      activeDiscountFilter(
        discountCode,
        subtotal,
        now
      ),

      {
        $inc: { usedCount: 1 },
        $set: { updatedAt: now }
      },

      {
        session,
        new: true
      }
    );

  // Sau khi tăng usedCount, kiểm tra lại với
  // giá trị trước lần sử dụng hiện tại.
  const result = validateDiscount(
    updatedDiscount
      ? {
          ...updatedDiscount.toObject(),
          usedCount: updatedDiscount.usedCount - 1
        }
      : null,

    subtotal,
    now
  );

  if (
    !result.valid ||
    result.amount !== discountAmount
  ) {
    const error = new Error(
      'Mã giảm giá đã thay đổi, hết hạn hoặc hết lượt.'
    );

    error.code = 'CART_CHANGED';
    throw error;
  }
}







const eligibleForPoints = Math.max(
  0,
  subtotal - discountAmount
);

// Giảm tối đa 20% tiền hàng sau mã giảm giá
const maxPointsByOrder = Math.floor(
  eligibleForPoints * 0.20 / 1000
);

if (pointsUsed > maxPointsByOrder) {
  const error = new Error(
    'Số điểm sử dụng vượt giới hạn của đơn hàng.'
  );
  error.code = 'CART_CHANGED';
  throw error;
}

const pointsDiscount = pointsUsed * 1000;

if (pointsUsed > 0) {
  const result = await User.updateOne(
    {
      _id: userId,
      loyaltyPoints: { $gte: pointsUsed },
      loyaltyDebtPoints: { $in: [0, null] }
    },
    {
      $inc: { loyaltyPoints: -pointsUsed }
    },
    { session }
  );

  if (result.modifiedCount !== 1) {
    const error = new Error(
      'Không đủ điểm thành viên hoặc tài khoản đang có điểm cần thu hồi.'
    );
    error.code = 'CART_CHANGED';
    throw error;
  }
}

// Tổng tiền thực tế sau tất cả ưu đãi
totalAmount = Math.max(
  0,
  subtotal +
  taxAmount +
  shippingFee -
  discountAmount -
  pointsDiscount
);


if (
  !Number.isSafeInteger(body.expected_total) ||
  body.expected_total !== totalAmount
) {
  const error = new Error(
    'Tổng tiền đã thay đổi. Vui lòng kiểm tra lại giỏ hàng.'
  );

  error.code = 'CART_CHANGED';

  throw error;
}

// Chuẩn bị dữ liệu Order mới

const orderData = orderCandidate.toObject();

orderData.pointsUsed = pointsUsed;
orderData.pointsDiscount = pointsDiscount;

orderData.discountAmount = discountAmount;
orderData.discountCode = discountCode || null;
orderData.totalAmount = totalAmount;



delete orderData._id;

// Lưu đơn hàng vào MongoDB trong transaction
const [createdOrder] = await Order.create(
  [orderData],
  { session }
);



if (pointsUsed > 0) {
  await LoyaltyTransaction.create([{
    _id: `redeem:${createdOrder._id}`,
    orderId: String(createdOrder._id),
    userId: String(userId),
    type: 'redeem',
    points: -pointsUsed,
    value: pointsDiscount,
    createdAt: new Date()
  }], { session });
}



// Xóa giỏ hàng sau khi đã tạo đơn
const deletion = await Cart.deleteOne(
  {
    _id: freshCart._id,
    user: userId
  },
  { session }
);

if (deletion.deletedCount !== 1) {
  const error = new Error(
    'Giỏ hàng đã thay đổi trong lúc đặt hàng.'
  );
  error.code = 'CART_CHANGED';
  throw error;
}

// Giữ mã đơn để trả về sau khi commit
orderId = String(createdOrder._id);



  });

} finally {
  await session.endSession();
}




// Đơn thật đã tạo thành công mới lưu địa chỉ
if (orderId && !reusedExisting && userId) {
  try {
    await rememberCheckoutAddress(
      userId,
      {
        recipientName: fullName,
        phone,
        addressLine: address,
        province
      },
      body.save_as_default === 'on'
    );

  } catch (addressError) {
    // Đơn đã đặt thành công, không trả thành lỗi checkout
    console.error(
      '[ADDRESS AFTER CHECKOUT]',
      addressError
    );
  }
}



//Phản hồi này nằm sau phần finally đóng MongoDB session, không nằm bên trong callback transaction.

//Mã 201 nghĩa là đơn mới đã được tạo. Mã 200 được dùng khi trả về đơn đã tồn tại.


return res.status(reusedExisting ? 200 : 201).json({
  success: true,
  message: 'Đã tạo đơn hàng thành công.',
  order_number: orderId,
  reused: reusedExisting
});






} catch (error) {


if (error.code === 11000) {
  const previous = await Order.findOne({
    user: req.session?.user?.id,
    checkoutRequestId: req.body?.checkoutRequestId
  }).select('_id').lean();

  if (previous) {
    return res.json({
      success: true,
      order_number: String(previous._id),
      reused: true
    });
  }

  return res.status(409).json({
    success: false,
    message: 'Mã xác nhận đơn hàng bị trùng.'
  });
}


 if (
  error.code === 'CART_CHANGED' ||
  error.code === 'DUPLICATE_REQUEST'
) {
    return res.status(409).json({
      success: false,
      message: error.message
    });
  }

  next(error);
}




});

module.exports = router;