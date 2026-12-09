
const express = require('express');
const mongoose = require('mongoose');
const { randomInt } = require('node:crypto');
const QRCode = require('qrcode');

const Order = require('../models/Order');

const User = require("../models/User");

const {
  isPayOSReady,
  createQRPayment,
  verifyPaymentWebhook
} = require('../services/payosService');

const router = express.Router();

async function requirePaymentAccount(req, res, next) {
  try {
    const userId = req.session?.user?.id;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Vui lòng đăng nhập."
      });
    }

    const account = await User.exists({
      _id: userId,
      isActive: true,
      deletedAt: null
    });

    if (!account) {
      return res.status(403).json({
        success: false,
        message: "Tài khoản không còn hoạt động."
      });
    }

    return next();

  } catch (error) {
    return next(error);
  }
}

// Kiểm tra đã nhập đủ các khóa cấu hình
router.get('/status', (req, res) => {
  res.json({ ready: isPayOSReady() });
});

// Webhook: payOS gửi thông báo về server
// Không yêu cầu đăng nhập, nhưng PHẢI xác minh chữ ký
router.post('/webhook', async (req, res) => {
  if (!isPayOSReady()) {
    return res.status(503).json({
      success: false,
      message: 'payOS chưa sẵn sàng.'
    });
  }

  let verified;

  try {
    verified = await verifyPaymentWebhook(req.body);
  } catch (error) {
    console.warn('[PAYOS] Chữ ký webhook không hợp lệ.');

    return res.status(400).json({
      success: false,
      message: 'Webhook không hợp lệ.'
    });
  }

  // Không xác nhận thanh toán với thông báo thất bại
  if (
    req.body?.success !== true ||
    req.body?.code !== '00' ||
    verified.code !== '00'
  ) {
    return res.json({ success: true, ignored: true });
  }

  try {
    const orderCode = Number(verified.orderCode);
    const amount = Number(verified.amount);

    if (
      !Number.isSafeInteger(orderCode) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      verified.currency !== 'VND'
    ) {
      return res.status(422).json({
        success: false,
        message: 'Dữ liệu thanh toán không hợp lệ.'
      });
    }

    const order = await Order.findOne({
      payosOrderCode: orderCode,
      paymentMethod: 'bank_transfer'
    });

    // payOS có thể gửi một webhook mẫu khi đăng ký
    if (!order) {
      return res.json({
        success: true,
        ignored: true
      });
    }

    // Phải khớp số tiền đã lưu trong MongoDB
    if (
      Number(order.totalAmount) !== amount ||
      (
        order.payosPaymentLinkId &&
        String(order.payosPaymentLinkId) !==
          String(verified.paymentLinkId)
      )
    ) {
      console.error('[PAYOS] Sai số tiền hoặc paymentLinkId');

      return res.status(409).json({
        success: false,
        message: 'Dữ liệu giao dịch không khớp đơn hàng.'
      });
    }

    // Webhook gửi lại cũng không được cập nhật trùng
    if (order.paymentStatus === 'paid') {
      return res.json({
        success: true,
        alreadyPaid: true
      });
    }

    if (
      order.paymentStatus !== 'unpaid' ||
      !['pending', 'confirmed'].includes(order.status)
    ) {
      console.error('[PAYOS] Đơn không ở trạng thái nhận tiền.');

      return res.status(409).json({
        success: false,
        message: 'Đơn cần đối soát thủ công.'
      });
    }

    const updated = await Order.findOneAndUpdate(
      
      
   {
  _id: order._id,
  payosOrderCode: orderCode,
  paymentMethod: "bank_transfer",
  totalAmount: amount,
  paymentStatus: "unpaid",
  status: {
    $in: ["pending", "confirmed"]
  }
},


      {
       
       
$set: {
  paymentStatus: "paid",
  payosReference: String(verified.reference || ""),
  payosPaidAt: new Date(),
  paidAt: new Date()
}


      },
      { new: true }
    );

    if (!updated) {
      // Có thể webhook đồng thời khác đã cập nhật trước
      const latest = await Order.findById(order._id);

      if (latest?.paymentStatus === 'paid') {
        return res.json({
          success: true,
          alreadyPaid: true
        });
      }

      return res.status(409).json({
        success: false,
        message: 'Trạng thái đơn đã thay đổi.'
      });
    }

    console.log('[PAYOS PAID]', String(updated._id));

    return res.json({
      success: true,
      message: 'Đã xác nhận thanh toán.'
    });

  } catch (error) {
    console.error('[PAYOS WEBHOOK]', error);

    return res.status(500).json({
      success: false,
      message: 'Không thể cập nhật giao dịch.'
    });
  }
});

// Khách xem trạng thái thanh toán của chính mình
router.get('/:id/state', requirePaymentAccount, async (req, res) => {
  try {
    const userId = req.session?.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Vui lòng đăng nhập.'
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn không hợp lệ.'
      });
    }

    const order = await Order.findOne({
      _id: req.params.id,
      user: userId,
      paymentMethod: 'bank_transfer'
    }).select('paymentStatus status payosQrCode');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn của bạn.'
      });
    }

    return res.json({
      success: true,
      paymentStatus: order.paymentStatus,
      orderStatus: order.status,
      hasQr: Boolean(order.payosQrCode),
      ready: isPayOSReady()
    });

  } catch (error) {
    console.error('[PAYOS STATE]', error);

    return res.status(500).json({
      success: false,
      message: 'Không kiểm tra được thanh toán.'
    });
  }
});

// Tạo hoặc đọc lại QR của đơn hàng
router.post('/:id/qr', requirePaymentAccount, async (req, res) => {
  try {
    const userId = req.session?.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Vui lòng đăng nhập.'
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn không hợp lệ.'
      });
    }

    const order = await Order.findOne({
      _id: req.params.id,
      user: userId,
      paymentMethod: 'bank_transfer',
      paymentStatus: 'unpaid',
      status: { $in: ['pending', 'confirmed'] }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Đơn không còn chờ thanh toán QR.'
      });
    }

    // Đọc QR đã lưu, không tạo yêu cầu thanh toán thứ hai
    if (order.payosQrCode && order.payosCheckoutUrl) {
      const qrImage = await QRCode.toDataURL(
        order.payosQrCode,
       {
  width: 360,
  margin: 4,
  errorCorrectionLevel: 'M'
}
      );

      return res.json({
        success: true,
        orderId: String(order._id),
        amount: order.totalAmount,
        qrImage,
        accountNumber: order.payosAccountNumber,
        accountName: order.payosAccountName,
        bin: order.payosBin,
        description: order.payosDescription,
        checkoutUrl: order.payosCheckoutUrl
      });
    }

    if (!isPayOSReady()) {
      return res.status(503).json({
        success: false,
        message: 'payOS chưa được cấu hình.'
      });
    }

    // Muốn nhận webhook thật phải có URL HTTPS công khai
    const baseUrl = String(
      process.env.APP_BASE_URL || ''
    ).replace(/\/$/, '');

    if (!/^https:\/\//i.test(baseUrl)) {
      return res.status(503).json({
        success: false,
        message: 'Chưa cấu hình APP_BASE_URL HTTPS.'
      });
    }

    // Một yêu cầu đang xử lý không được tạo lại mã mới.
    // Nếu trước đó lỗi, cần đối soát mã này trên payOS.
    if (order.payosOrderCode) {
      return res.status(409).json({
        success: false,
        message: 'Mã thanh toán đã được giữ. Cần đối soát trên payOS trước khi thử lại.'
      });
    }

    const amount = Number(order.totalAmount);

    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return res.status(422).json({
        success: false,
        message: 'Tổng tiền không hợp lệ.'
      });
    }

    const orderCode = randomInt(100000000, 999999999);

    // Giữ mã thanh toán một lần duy nhất
    const reserved = await Order.findOneAndUpdate(
      
      
      {
  _id: order._id,
  user: userId,
  payosOrderCode: null,
  paymentStatus: "unpaid",
  paymentMethod: "bank_transfer",
  status: {
    $in: ["pending", "confirmed"]
  },
  totalAmount: amount
},


      {
        $set: { payosOrderCode: orderCode }
      },
      { new: true }
    );

    if (!reserved) {
      return res.status(409).json({
        success: false,
        message: 'Đơn đang được tạo QR ở yêu cầu khác.'
      });
    }

    // Gọi hệ thống thanh toán thật
    const payment = await createQRPayment({
      orderCode,
      amount,
      returnUrl: `${baseUrl}/payment/${order._id}`,
      cancelUrl: `${baseUrl}/payment/${order._id}`
    });

    if (
      Number(payment.orderCode) !== orderCode ||
      Number(payment.amount) !== amount ||
      !payment.qrCode ||
      !payment.checkoutUrl ||
      !payment.paymentLinkId
    ) {
      throw new Error('Kết quả tạo QR không hợp lệ.');
    }

    // Lưu QR vào đơn hàng, kể cả khi webhook đến rất nhanh
    const saved = await Order.updateOne(
      {
        _id: order._id,
        payosOrderCode: orderCode
      },
      {
        $set: {
          payosPaymentLinkId: payment.paymentLinkId,
          payosCheckoutUrl: payment.checkoutUrl,
          payosQrCode: payment.qrCode,
          payosAccountNumber: payment.accountNumber,
          payosAccountName: payment.accountName,
          payosBin: payment.bin,
          payosDescription: payment.description ||
            `CH${String(orderCode).slice(-7)}`
        }
      }
    );

    if (saved.matchedCount !== 1) {
      throw new Error('Không lưu được QR vào MongoDB.');
    }

    const qrImage = await QRCode.toDataURL(
      payment.qrCode,
      {
  width: 360,
  margin: 4,
  errorCorrectionLevel: 'M'
}
    );

    return res.json({
      success: true,
      orderId: String(order._id),
      amount,
      qrImage,
      accountNumber: payment.accountNumber,
      accountName: payment.accountName,
      bin: payment.bin,
      description: payment.description ||
        `CH${String(orderCode).slice(-7)}`,
      checkoutUrl: payment.checkoutUrl
    });

  } catch (error) {
    console.error('[PAYOS QR]', error);

    return res.status(502).json({
      success: false,
      message: 'Không thể tạo QR. Nếu mã thanh toán đã được giữ, hãy kiểm tra trạng thái trên payOS trước khi thử lại.'
    });
  }
});

module.exports = router;
