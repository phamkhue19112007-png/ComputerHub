const mongoose = require('mongoose');
const Product = require('../models/Product');

function toSlug(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function makeUniqueSlug(baseValue, ignoreId = null) {
  const base = toSlug(baseValue) || `san-pham-${Date.now()}`;
  let slug = base;
  let number = 1;

  while (true) {
    const query = { slug };
    if (ignoreId) query._id = { $ne: ignoreId };

    const exists = await Product.exists(query);
    if (!exists) return slug;

    number += 1;
    slug = `${base}-${number}`;
  }
}

function productLookup(identifier, { includeInactive = false } = {}) {
  const base = includeInactive ? {} : { isActive: true };

  if (mongoose.isValidObjectId(identifier)) {
    return { ...base, _id: identifier };
  }

  return { ...base, slug: String(identifier).toLowerCase() };
}

function normalizeProductBody(body = {}) {
  const data = {};

  if (body.name !== undefined) data.name = String(body.name).trim();
  if (body.description !== undefined) data.description = String(body.description).trim();
  if (body.brand !== undefined) data.brand = String(body.brand).trim();
  if (body.sku !== undefined) data.sku = String(body.sku).trim();

  if (body.price !== undefined) data.price = Number(body.price);
  if (body.originalPrice !== undefined) {
    data.originalPrice = body.originalPrice === '' || body.originalPrice === null
      ? null
      : Number(body.originalPrice);
  }
  if (body.stock !== undefined) data.stock = Number(body.stock);

  // Hỗ trợ cả tên field hiện tại `category` và tên trong tài liệu `categoryId`.
  if (body.category !== undefined || body.categoryId !== undefined) {
    const category = body.category ?? body.categoryId;
    data.category = category || null;
  }

  if (body.images !== undefined) {
    data.images = Array.isArray(body.images)
      ? body.images.filter(Boolean).map(String)
      : String(body.images)
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
  }

  if (body.tags !== undefined) {
    data.tags = Array.isArray(body.tags)
      ? body.tags.filter(Boolean).map(String)
      : String(body.tags)
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
  }

  if (body.specs !== undefined) data.specs = body.specs;
  if (body.isFeatured !== undefined) data.isFeatured = Boolean(body.isFeatured);
  if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);

  return data;
}

// GET /api/products
async function getProducts(req, res, next) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const filter = {};

    // Mặc định chỉ lấy sản phẩm đang bán. Dùng ?includeInactive=true để lấy cả sản phẩm ẩn.
    if (req.query.includeInactive !== 'true') {
      filter.isActive = true;
    }

    if (req.query.q) {
      const keyword = String(req.query.q).trim();
      filter.$or = [
        { name: { $regex: keyword, $options: 'i' } },
        { description: { $regex: keyword, $options: 'i' } },
        { brand: { $regex: keyword, $options: 'i' } },
        { sku: { $regex: keyword, $options: 'i' } }
      ];
    }

    if (req.query.brand) {
      filter.brand = { $regex: `^${String(req.query.brand).trim()}$`, $options: 'i' };
    }

    if (req.query.category) {
      filter.category = req.query.category;
    }

    if (req.query.minPrice || req.query.maxPrice) {
      filter.price = {};
      if (req.query.minPrice) filter.price.$gte = Number(req.query.minPrice);
      if (req.query.maxPrice) filter.price.$lte = Number(req.query.maxPrice);
    }

    const sortMap = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      name_asc: { name: 1 },
      name_desc: { name: -1 }
    };
    const sort = sortMap[req.query.sort] || sortMap.newest;

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate('category')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter)
    ]);

    res.json({
      success: true,
      data: products,
      pagination: {
        page,
        limit,
        total,
        pages: Math.max(Math.ceil(total / limit), 1)
      }
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/products/:idOrSlug
async function getProductById(req, res, next) {
  try {
    const product = await Product.findOne(
      productLookup(req.params.idOrSlug, { includeInactive: req.query.includeInactive === 'true' })
    )
      .populate('category')
      .lean();

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm'
      });
    }

    res.json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
}

// POST /api/products
async function createProduct(req, res, next) {
  try {
    const data = normalizeProductBody(req.body);

    if (!data.name) {
      return res.status(400).json({ success: false, message: 'Tên sản phẩm là bắt buộc' });
    }

    if (!Number.isFinite(data.price) || data.price < 0) {
      return res.status(400).json({ success: false, message: 'Giá sản phẩm không hợp lệ' });
    }

    data.slug = await makeUniqueSlug(req.body.slug || data.name);

    const product = await Product.create(data);
    await product.populate('category');

    res.status(201).json({
      success: true,
      message: 'Thêm sản phẩm thành công',
      data: product
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: `Dữ liệu bị trùng: ${Object.keys(error.keyPattern || {}).join(', ') || 'slug/sku'}`
      });
    }
    next(error);
  }
}

// PUT/PATCH /api/products/:idOrSlug
async function updateProduct(req, res, next) {
  try {
    const product = await Product.findOne(
      productLookup(req.params.idOrSlug, { includeInactive: true })
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm' });
    }

    const data = normalizeProductBody(req.body);

    if (data.price !== undefined && (!Number.isFinite(data.price) || data.price < 0)) {
      return res.status(400).json({ success: false, message: 'Giá sản phẩm không hợp lệ' });
    }

    if (req.body.slug !== undefined) {
      data.slug = await makeUniqueSlug(req.body.slug || data.name || product.name, product._id);
    } else if (data.name && data.name !== product.name) {
      // Giữ slug cũ nếu chỉ đổi tên. Muốn đổi slug thì gửi field `slug`.
    }

    Object.assign(product, data);
    await product.save();
    await product.populate('category');

    res.json({
      success: true,
      message: 'Cập nhật sản phẩm thành công',
      data: product
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: `Dữ liệu bị trùng: ${Object.keys(error.keyPattern || {}).join(', ') || 'slug/sku'}`
      });
    }
    next(error);
  }
}

// DELETE /api/products/:idOrSlug
async function deleteProduct(req, res, next) {
  try {
    const product = await Product.findOne(
      productLookup(req.params.idOrSlug, { includeInactive: true })
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm' });
    }

    // Soft delete: không xóa document khỏi MongoDB để không làm hỏng lịch sử đơn hàng.
    product.isActive = false;
    await product.save();

    res.json({
      success: true,
      message: 'Đã ẩn/xóa sản phẩm khỏi cửa hàng',
      data: {
        _id: product._id,
        slug: product.slug,
        isActive: product.isActive
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct
};
