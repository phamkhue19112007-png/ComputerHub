
const express = require('express');
const mongoose = require('mongoose');
const { randomUUID, randomBytes, timingSafeEqual } =
  require('node:crypto');

const User = require('../models/User');
const Product = require('../models/Product');
const ProductVariant = require('../models/ProductVariant');

const {
  skuCode,
  variantFields
} = require('../services/skuRules');

const router = express.Router();





function parseVariantImages(value) {
  const images = String(value ?? '')
    .split(/\r?\n/)
    .map(item => item.trim())
    .filter(Boolean);

  if (images.length > 5) {
    throw new Error('Mỗi biến thể chỉ được tối đa 5 ảnh.');
  }

  const localPath =
    /^\/images\/products\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/i;

  for (const image of images) {
    if (localPath.test(image)) continue;

    let valid = false;

    try {
      const url = new URL(image);
      valid =
        url.protocol === 'https:' &&
        Boolean(url.hostname) &&
        !url.username &&
        !url.password;
    } catch {
      valid = false;
    }

    if (!valid) {
      throw new Error(
        'Ảnh phải là đường dẫn /images/products/ ' +
        'hoặc URL HTTPS hợp lệ.'
      );
    }
  }

  return [...new Set(images)];
}





// Kiểm tra quyền Admin bằng MongoDB
router.use(async (req, res, next) => {
  try {
    const userId = req.session?.user?.id;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: 'Vui lòng đăng nhập Admin.'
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
        message: 'Không có quyền quản lý SKU.'
      });
    }

    next();
  } catch (error) {
    next(error);
  }
});

// Chống yêu cầu giả mạo
function checkToken(req, res, next) {
  const expected = req.session?.skuAdminToken || '';
  const received = req.get('X-SKU-CSRF') || '';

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
      message: 'Phiên bảo mật không hợp lệ.'
    });
  }

  next();
}

function sendError(res, error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'SKU đã tồn tại.'
    });
  }

  console.error('[SKU ADMIN]', error);

  return res.status(400).json({
    success: false,
    message: error.message || 'Không thể lưu biến thể.'
  });
}

async function skuExists(sku, exceptProductId = null) {
  const [product, variant] = await Promise.all([
    Product.exists({
      sku,
      ...(exceptProductId
        ? { _id: { $ne: exceptProductId } }
        : {})
    }),
    ProductVariant.exists({ sku })
  ]);

  return Boolean(product || variant);
}

// Trang quản trị
router.get('/', async (req, res, next) => {
  try {
    if (!req.session.skuAdminToken) {
      req.session.skuAdminToken =
        randomBytes(24).toString('hex');
    }

    const [products, variants] = await Promise.all([
      Product.find()
        .select('name slug sku price stock isActive')
        .sort({ name: 1 })
        .lean(),

      ProductVariant.find()
        .sort({ createdAt: -1 })
        .lean()
    ]);

    res.render('admin/variant-manager', {
      products,
      variants,
      skuAdminToken: req.session.skuAdminToken
    });

  } catch (error) {
    next(error);
  }
});

// Đặt SKU cho sản phẩm gốc
router.put(
  '/api/base/:id',
  checkToken,
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: 'Mã sản phẩm không hợp lệ.'
        });
      }

      const product = await Product.findById(req.params.id);

      if (!product) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy sản phẩm.'
        });
      }

      const sku = skuCode(req.body?.sku, 'P');

      // Giữ SKU đã cấp để tránh nhầm lịch sử bán hàng
      if (product.sku && product.sku !== sku) {
        return res.status(409).json({
          success: false,
          message: 'SKU đã cấp không được đổi. Hãy giữ mã cũ.'
        });
      }

      if (await skuExists(sku, product._id)) {
        return res.status(409).json({
          success: false,
          message: 'SKU đã tồn tại.'
        });
      }

      product.sku = sku;
      await product.save();

      res.json({ success: true, sku });

    } catch (error) {
      sendError(res, error);
    }
  }
);

// Tạo biến thể mới
router.post('/api', checkToken, async (req, res) => {
  const images = parseVariantImages(req.body?.images);
  try {
    const productId = String(req.body?.productId || '');

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Sản phẩm không hợp lệ.'
      });
    }

    const product = await Product.findOne({
      _id: productId,
      isActive: true
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm đang bán.'
      });
    }

    const sku = skuCode(req.body?.sku, 'V');

    if (await skuExists(sku)) {
      return res.status(409).json({
        success: false,
        message: 'SKU đã được sử dụng.'
      });
    }

    const fields = variantFields(req.body);


const now = new Date();

const variant = await ProductVariant.create({
  _id: `VAR-${randomUUID()}`,
  productId: String(product._id),
  sku,
  ...fields,
  images,
  isActive: true,
  createdAt: now,
  updatedAt: now
});


    res.status(201).json({
      success: true,
      id: variant._id,
      sku: variant.sku
    });

  } catch (error) {
    sendError(res, error);
  }
});

// Sửa tên, giá, kho, thuộc tính
router.put('/api/:id', checkToken, async (req, res) => {
  try {
    const fields = variantFields(req.body);

    const images = parseVariantImages(req.body?.images);

    const variant = await ProductVariant.findOneAndUpdate(
      { _id: req.params.id },
      { $set: { ...fields, images } },
      { new: true, runValidators: true }
    );

    if (!variant) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy biến thể.'
      });
    }

    res.json({ success: true });

  } catch (error) {
    sendError(res, error);
  }
});

// Bật hoặc ẩn biến thể
router.patch(
  '/api/:id/status',
  checkToken,
  async (req, res) => {
    try {
      const active = req.body?.isActive;

      if (typeof active !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'Trạng thái không hợp lệ.'
        });
      }

      const variant = await ProductVariant.findById(
        req.params.id
      );

      if (!variant) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy biến thể.'
        });
      }

      if (!active && variant.isActive) {
        const remaining =
          await ProductVariant.countDocuments({
            productId: variant.productId,
            isActive: true
          });

        if (remaining <= 1) {
          return res.status(409).json({
            success: false,
            message:
              'Không thể ẩn biến thể cuối cùng. ' +
              'Hãy ẩn sản phẩm gốc nếu ngừng kinh doanh.'
          });
        }
      }

      variant.isActive = active;
      await variant.save();

      res.json({ success: true });

    } catch (error) {
      sendError(res, error);
    }
  }
);

module.exports = router;
