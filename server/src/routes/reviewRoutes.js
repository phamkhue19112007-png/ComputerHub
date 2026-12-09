
const express = require('express');
const {
  timingSafeEqual
} = require('node:crypto');

const Product = require('../models/Product');
const User = require('../models/User');
const Review = require('../models/Review');

const {
  canReviewProduct
} = require('../services/reviewService');

const {
  receiveReviewFiles,
  saveReviewMedia,
  cleanupTemp,
  removePaths
} = require('../middleware/reviewUpload');

const router = express.Router();

router.post(
  '/:slug/reviews',

  // Bước 1: Kiểm tra quyền TRƯỚC khi nhận file
  async (req, res, next) => {
    try {
      const userId = req.session?.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập.'
        });
      }

      const token = req.get('X-Review-CSRF') || '';
      const expected =
        req.session.reviewCsrfToken || '';

      if (
        !expected ||
        token.length !== expected.length ||
        !timingSafeEqual(
          Buffer.from(token),
          Buffer.from(expected)
        )
      ) {
        return res.status(403).json({
          success: false,
          message:
            'Phiên bảo mật không hợp lệ. Tải lại trang.'
        });
      }

      const [user, product] = await Promise.all([
        User.exists({
          _id: userId,
          isActive: true
        }),

        Product.findOne({
          slug: req.params.slug,
          isActive: true
        }).select('_id slug')
      ]);

      if (!user || !product) {
        return res.status(404).json({
          success: false,
          message:
            'Tài khoản hoặc sản phẩm không tồn tại.'
        });
      }

      if (!await canReviewProduct(
        userId,
        product._id
      )) {
        return res.status(403).json({
          success: false,
          message:
            'Chỉ khách đã mua đúng sản phẩm, ' +
            'đơn completed và paid, chưa hoàn tiền, ' +
            'mới được đánh giá.'
        });
      }

      if (await Review.exists({
        user: userId,
        product: product._id
      })) {
        return res.status(409).json({
          success: false,
          message:
            'Bạn đã đánh giá sản phẩm này rồi.'
        });
      }

      req.reviewProduct = product;
      next();

    } catch (error) {
      next(error);
    }
  },

  // Bước 2: Nhận file sau khi xác minh quyền
  receiveReviewFiles,

  // Bước 3: Xử lý và lưu đánh giá
  async (req, res, next) => {
    let media;

    try {
      const rating = Number(req.body?.rating);
      const comment = String(
        req.body?.comment || ''
      ).trim();

      if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5 ||
        comment.length < 10 ||
        comment.length > 1000
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Chọn 1–5 sao và nhận xét từ 10–1000 ký tự.'
        });
      }

      // Kiểm tra lại trước khi ghi
      if (!await canReviewProduct(
        req.session.user.id,
        req.reviewProduct._id
      )) {
        return res.status(403).json({
          success: false,
          message:
            'Đơn hàng không còn đủ điều kiện.'
        });
      }

      media = await saveReviewMedia(req);

      await Review.create({
        user: req.session.user.id,
        product: req.reviewProduct._id,
        rating,
        comment,
        images: media.images,
        videoUrl: media.videoUrl,
        isApproved: true
      });

      const io = req.app.get('io');

if (io) {
  io.to('product:' + req.reviewProduct.slug).emit(
    'review:new',
    {
      productSlug: req.reviewProduct.slug
    }
  );
}

      return res.status(201).json({
        success: true,
        message: 'Đã đăng đánh giá.'
      });

    } catch (error) {
      if (media) {
        await removePaths(media.savedPaths);
      }

      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message:
            'Bạn đã đánh giá sản phẩm này rồi.'
        });
      }

      if (
        error.message &&
        /Ảnh|Video|video/.test(error.message)
      ) {
        return res.status(400).json({
          success: false,
          message: error.message
        });
      }

      next(error);

    } finally {
      await cleanupTemp(req);
    }
  }
);

router.patch("/:slug/reviews/edit", async (req, res, next) => {
  try {
    const userId = req.session?.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Vui lòng đăng nhập."
      });
    }

    const token = req.get("X-Review-CSRF") || "";
    const expected = req.session.reviewCsrfToken || "";

    if (
      !/^[a-f0-9]{48}$/.test(token) ||
      !/^[a-f0-9]{48}$/.test(expected) ||
      !timingSafeEqual(
        Buffer.from(token),
        Buffer.from(expected)
      )
    ) {
      return res.status(403).json({
        success: false,
        message: "Phiên bảo mật không hợp lệ."
      });
    }

    const user = await User.exists({
      _id: userId,
      isActive: true
    });

    const product = await Product.findOne({
      slug: req.params.slug,
      isActive: true
    }).select("_id");

    if (!user || !product) {
      return res.status(404).json({
        success: false,
        message: "Tài khoản hoặc sản phẩm không hợp lệ."
      });
    }

    if (!await canReviewProduct(userId, product._id)) {
      return res.status(403).json({
        success: false,
        message: "Bạn không còn đủ điều kiện đánh giá."
      });
    }

    const rating = Number(req.body?.rating);

    const comment =
      typeof req.body?.comment === "string"
        ? req.body.comment.trim()
        : "";

    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      comment.length < 10 ||
      comment.length > 1000
    ) {
      return res.status(400).json({
        success: false,
        message: "Chọn 1–5 sao và nhận xét từ 10–1000 ký tự."
      });
    }

    const ownerFilter = {
      user: userId,
      product: product._id,
      isApproved: true
    };

    const review = await Review.findOne(ownerFilter)
      .select("_id rating comment __v")
      .lean();

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy đánh giá được phép chỉnh sửa."
      });
    }

    if (
      review.rating === rating &&
      review.comment === comment
    ) {
      return res.json({
        success: true,
        message: "Nội dung đánh giá không thay đổi."
      });
    }

    const now = new Date();

    const result = await Review.updateOne(
      {
        ...ownerFilter,
        _id: review._id,
        __v: review.__v ?? { $exists: false }
      },
      {
        $set: {
          rating,
          comment,
          editedAt: now
        },
        $push: {
          editHistory: {
            $each: [
              {
                rating: review.rating,
                comment: review.comment,
                editedAt: now
              }
            ],
            $slice: -20
          }
        },
        $inc: {
          __v: 1
        }
      },
      {
        runValidators: true
      }
    );

    if (result.matchedCount !== 1) {
      return res.status(409).json({
        success: false,
        message: "Đánh giá đã thay đổi. Vui lòng tải lại trang."
      });
    }

    const io = req.app.get("io");

if (io) {
  io.to(
    "product:" + req.params.slug
  ).emit("review:updated", {
    productSlug: req.params.slug
  });
}

    return res.json({
      success: true,
      message: "Đã cập nhật đánh giá."
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
