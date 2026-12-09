
const User = require('../models/User');
const Order = require('../models/Order');
const LoyaltyTransaction = require('../models/LoyaltyTransaction');

// Quy định thưởng điểm
function calculateLoyaltyPoints({
  eligibleAmount,
  itemCount,
  distinctProductCount,
  isFirstCompletedOrder,
  completedLast30Days,
  previousTotalSpent
}) {
  const amount = Math.max(0, eligibleAmount);

  // 1 điểm / 100.000đ
  const basePoints = Math.floor(amount / 100000);

  // Thưởng đơn thành công đầu tiên
  const welcomeBonus = isFirstCompletedOrder ? 20 : 0;

  // Thưởng mua từ 3 món
  const quantityBonus = itemCount >= 3 ? 10 : 0;

  // Thưởng mua ít nhất 3 sản phẩm khác nhau
  const productBonus = distinctProductCount >= 3 ? 15 : 0;

  // Mỗi đơn thứ 3, 6, 9... trong vòng 30 ngày
  const frequencyBonus =
    (completedLast30Days + 1) % 3 === 0 ? 30 : 0;

  // Thưởng khi vượt mốc chi tiêu
  const newTotalSpent = previousTotalSpent + amount;

  const milestone10M =
    previousTotalSpent < 10000000 &&
    newTotalSpent >= 10000000 ? 50 : 0;

  const milestone50M =
    previousTotalSpent < 50000000 &&
    newTotalSpent >= 50000000 ? 100 : 0;

  return basePoints +
    welcomeBonus +
    quantityBonus +
    productBonus +
    frequencyBonus +
    milestone10M +
    milestone50M;
}

// Cộng điểm, ưu tiên trả nợ điểm nếu có
async function creditPoints(userId, points, session) {
  if (points <= 0) {
  return { usablePoints: 0, debtPaid: 0 };
}

  const user = await User.findById(userId).session(session);

  if (!user) {
    throw new Error('Không tìm thấy tài khoản.');
  }

  const debtPaid = Math.min(
    points,
    Number(user.loyaltyDebtPoints || 0)
  );

  const usablePoints = points - debtPaid;

  const result = await User.updateOne(
    { _id: userId },
    {
      $inc: {
        loyaltyPoints: usablePoints,
        loyaltyDebtPoints: -debtPaid
      }
    },
    { session }
  );

  if (result.matchedCount !== 1) {
    throw new Error('Không thể cập nhật điểm.');
  }

 return { usablePoints, debtPaid };
}

async function awardLoyaltyPointsForOrder(orderId, session) {
  if (!session?.inTransaction()) {
    throw new Error('Phải sử dụng MongoDB transaction.');
  }

  const order = await Order.findOne({
    _id: orderId,
    status: 'completed',
    paymentStatus: 'paid'
  }).session(session);

  if (!order || !order.user) {
    throw new Error('Đơn chưa đủ điều kiện nhận điểm.');
  }

  const id = String(order._id);

  const existing = await LoyaltyTransaction.findOne({
    orderId: id,
    type: 'earn'
  }).session(session);

  if (existing) return 0;

  const filter = {
    user: order.user,
    status: 'completed',
    paymentStatus: 'paid',
    _id: { $ne: order._id }
  };

  const completedBefore = await Order.countDocuments(
    filter
  ).session(session);

  const last30Days = new Date(
    Date.now() - 30 * 24 * 60 * 60 * 1000
  );

  const completedLast30Days = await Order.countDocuments({
    ...filter,
    createdAt: { $gte: last30Days }
  }).session(session);

  // Tổng tiền hàng hợp lệ đã mua trước đơn này
  const spending = await Order.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        total: {
          $sum: {
            $max: [
              0,
              {
                $subtract: [
                  { $ifNull: ['$subtotal', 0] },
                  {
                    $add: [
                      { $ifNull: ['$discountAmount', 0] },
                      { $ifNull: ['$pointsDiscount', 0] }
                    ]
                  }
                ]
              }
            ]
          }
        }
      }
    }
  ]).session(session);

  const previousTotalSpent = spending[0]?.total || 0;

  const itemCount = order.items.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

  const distinctProductCount = new Set(
    order.items.map(item => String(item.product))
  ).size;

  const eligibleAmount = Math.max(
    0,
    Number(order.subtotal || 0) -
    Number(order.discountAmount || 0) -
    Number(order.pointsDiscount || 0)
  );

  const points = calculateLoyaltyPoints({
    eligibleAmount,
    itemCount,
    distinctProductCount,
    isFirstCompletedOrder: completedBefore === 0,
    completedLast30Days,
    previousTotalSpent
  });

const { debtPaid } = await creditPoints(
  order.user,
  points,
  session
);

  await LoyaltyTransaction.create([{
    _id: `earn:${id}`,
    orderId: id,
    userId: String(order.user),
    
type: 'earn',
points,
debtPaid,
value: eligibleAmount,

    createdAt: new Date()
  }], { session });

  


  return points;
}

// Thu hồi điểm thưởng và trả điểm đã sử dụng
async function reverseLoyaltyForOrder(order, session) {
  const id = String(order._id);

  const earned = await LoyaltyTransaction.findOne({
    orderId: id,
    type: 'earn'
  }).session(session);

  if (earned) {
    const reversed = await LoyaltyTransaction.findOne({
      orderId: id,
      type: 'reverse_earn'
    }).session(session);

    if (!reversed) {
      const user = await User.findById(
        order.user
      ).session(session);

      if (!user) {
        throw new Error('Không tìm thấy tài khoản.');
      }




    
const debtPaid = Math.min(
  earned.points,
  Math.max(0, Number(earned.debtPaid || 0))
);

const creditedToWallet = earned.points - debtPaid;

const takeBack = Math.min(
  Number(user.loyaltyPoints || 0),
  creditedToWallet
);

const debt = debtPaid + creditedToWallet - takeBack;





      await User.updateOne(
        { _id: order.user },
        {
          $inc: {
            loyaltyPoints: -takeBack,
            loyaltyDebtPoints: debt
          }
        },
        { session }
      );

      await LoyaltyTransaction.create([{
        _id: `reverse_earn:${id}`,
        orderId: id,
        userId: String(order.user),
        type: 'reverse_earn',
        points: -earned.points,
        value: earned.value,
        createdAt: new Date()
      }], { session });
    }
  }

  // Trả lại điểm đã dùng để giảm giá đơn này
  const pointsUsed = Number(order.pointsUsed || 0);

  if (pointsUsed > 0) {
    const refunded = await LoyaltyTransaction.findOne({
      orderId: id,
      type: 'refund_redeem'
    }).session(session);

    if (!refunded) {
      await creditPoints(
        order.user,
        pointsUsed,
        session
      );

      await LoyaltyTransaction.create([{
        _id: `refund_redeem:${id}`,
        orderId: id,
        userId: String(order.user),
        type: 'refund_redeem',
        points: pointsUsed,
        value: Number(order.pointsDiscount || 0),
        createdAt: new Date()
      }], { session });
    }
  }
}

module.exports = {
  calculateLoyaltyPoints,
  awardLoyaltyPointsForOrder,
  reverseLoyaltyForOrder
};
