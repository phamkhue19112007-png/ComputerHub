
const Order = require('../models/Order');
const Review = require('../models/Review');

const validPurchase = {
  status: 'completed',
  paymentStatus: 'paid'
};

async function canReviewProduct(userId, productId) {
  if (!userId) return false;

  return Boolean(await Order.exists({
    user: userId,
    'items.product': productId,
    ...validPurchase
  }));
}

function isReviewMedia(url, isImage) {

  if (typeof url !== 'string') {
    return false;
  }

  const extension = isImage
    ? /\.webp$/
    : /\.(mp4|webm)$/;

  if (
    /^\/review-media\/[a-z0-9-]+\.(webp|mp4|webm)$/.test(url)
  ) {
    return extension.test(url);
  }

  try {
    const parsed = new URL(url);

    return (
      parsed.protocol === 'https:' &&
      parsed.origin === process.env.REVIEW_BLOB_ORIGIN &&
      /^\/reviews\/[a-z0-9-]+\.(webp|mp4|webm)$/.test(
        parsed.pathname
      ) &&
      extension.test(parsed.pathname)
    );

  } catch {
    return false;
  }

}

async function getPublicReviews(productId) {
  const purchasers = await Order.distinct('user', {
    'items.product': productId,
    ...validPurchase
  });

  const rows = await Review.find({
    product: productId,
    user: { $in: purchasers },
    isApproved: true
  })
    .populate('user', 'fullName')
    .sort({ createdAt: -1 })
    .lean();

  return rows.map(row => ({
    reviewer: row.user?.fullName || 'Khách đã mua',
    rating: row.rating,
    comment: row.comment,


  images: (row.images || []).filter(
  url => isReviewMedia(url, true)
),

videoUrl: isReviewMedia(row.videoUrl, false)
  ? row.videoUrl
  : null,


    created_at: row.createdAt,
edited_at: row.editedAt || null
  }));
}

async function getRatingStatsMap(productIds = null) {
  const match = { isApproved: true };

  if (productIds) {
    if (!productIds.length) return new Map();

    match.product = { $in: productIds };
  }

  const rows = await Review.aggregate([
    { $match: match },

    {
      $lookup: {
        from: 'orders',
        let: {
          author: '$user',
          product: '$product'
        },

        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$user', '$$author'] },
                  { $eq: ['$status', 'completed'] },
                  { $eq: ['$paymentStatus', 'paid'] },
                  {
                    $in: [
                      '$$product',
                      { $ifNull: ['$items.product', []] }
                    ]
                  }
                ]
              }
            }
          },

          { $limit: 1 }
        ],

        as: 'eligibleOrders'
      }
    },

    {
      $match: {
        'eligibleOrders.0': { $exists: true }
      }
    },

    {
      $group: {
        _id: '$product',
        average: { $avg: '$rating' },
        count: { $sum: 1 }
      }
    }
  ]);

  return new Map(
    rows.map(r => [
      String(r._id),
      {
        average: r.average,
        count: r.count
      }
    ])
  );
}

module.exports = {
  canReviewProduct,
  getPublicReviews,
  getRatingStatsMap
};
