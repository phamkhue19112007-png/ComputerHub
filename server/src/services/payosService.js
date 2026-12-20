
const { PayOS } = require('@payos/node');

// Kiểm tra đã có đủ khóa payOS chưa
function isPayOSReady() {

  const hasKeys = Boolean(
    process.env.PAYOS_CLIENT_ID &&
    process.env.PAYOS_API_KEY &&
    process.env.PAYOS_CHECKSUM_KEY
  );

  if (!hasKeys) {
    return false;
  }

  try {

    const url = new URL(
      process.env.APP_BASE_URL
    );

    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash
    );

  } catch {
    return false;
  }

}

// Tạo kết nối payOS
function getPayOS() {
  if (!isPayOSReady()) {
    throw new Error(
      'payOS chưa được cấu hình hoặc chưa xác thực.'
    );
  }

  return new PayOS({
    clientId: process.env.PAYOS_CLIENT_ID,
    apiKey: process.env.PAYOS_API_KEY,
    checksumKey: process.env.PAYOS_CHECKSUM_KEY
  });
}

// Tạo yêu cầu thanh toán QR
async function createQRPayment({
  orderCode,
  amount,
  returnUrl,
  cancelUrl
}) {
  if (
    !Number.isSafeInteger(orderCode) ||
    orderCode <= 0
  ) {
    throw new Error('Mã thanh toán không hợp lệ.');
  }

  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    throw new Error('Số tiền thanh toán không hợp lệ.');
  }

  const payOS = getPayOS();

  const payment = await payOS.paymentRequests.create({
    orderCode,
    amount,
    description: 'CH' + String(orderCode).slice(-7),
    returnUrl,
    cancelUrl
  });

  return payment;
}

// Xác thực thông báo thanh toán từ payOS
async function verifyPaymentWebhook(payload) {
  const payOS = getPayOS();

  return await payOS.webhooks.verify(payload);
}

module.exports = {
  isPayOSReady,
  createQRPayment,
  verifyPaymentWebhook
};
