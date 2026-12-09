
const express = require('express');
const mongoose = require('mongoose');

const Cart = require('../models/Cart');
const Product = require('../models/Product');
const ProductVariant = require('../models/ProductVariant');

const router = express.Router();

// Yêu cầu khách hàng đăng nhập
router.use((req, res, next) => {
  if (!req.session?.user?.id) {
    return res.status(401).json({
      success: false,
      message: 'Vui lòng đăng nhập.'
    });
  }
  next();
});

// POST /api/cart/items
router.post('/items', async (req, res, next) => {
  try {
    const { productId, variantId = null } = req.body || {};
    const quantity = Number(req.body?.quantity);

    // 1. Kiểm tra dữ liệu gửi từ frontend
    if (!mongoose.isValidObjectId(productId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 || quantity > 99) {
      return res.status(400).json({
        success: false,
        message: 'Sản phẩm hoặc số lượng không hợp lệ.'
      });
    }

    // 2. Tìm sản phẩm trong MongoDB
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

    // 3. Xác định phiên bản và tồn kho
    let selectedVariantId = null;
    let stock = product.stock;

    // Trang chi tiết đang dùng productId làm ID
    // phiên bản mặc định nếu sản phẩm không có variant.
    if (variantId &&
        String(variantId) !== String(product._id)) {

      const variant = await ProductVariant.findOne({
        _id: String(variantId),
        productId: String(product._id),
        isActive: true
      });

      if (!variant) {
        return res.status(400).json({
          success: false,
          message: 'Phiên bản không hợp lệ.'
        });
      }

      selectedVariantId = String(variant._id);
      stock = variant.stock;


    } else {
      // Khách chọn mua bản gốc.
      // selectedVariantId giữ nguyên null.
      // stock giữ giá trị product.stock.
    }


     

    // 4. Tìm giỏ hàng của tài khoản đăng nhập
    const userId = req.session.user.id;

   
    let cart = await Cart.findOne({ user: userId });

    if (!cart) {
      cart = new Cart({
        user: userId,
        items: []
      });
    }

    // 5. Kiểm tra sản phẩm đã nằm trong giỏ chưa
    const existing = cart.items.find(item =>
      String(item.product) === String(product._id) &&
      (item.variantId || null) === selectedVariantId
    );

    const newQuantity =
      (existing?.quantity || 0) + quantity;

    if (newQuantity > stock || newQuantity > 99) {
      return res.status(409).json({
        success: false,
        message: 'Số lượng vượt quá tồn kho hoặc giới hạn 99.'
      });
    }

    // 6. Cập nhật hoặc thêm sản phẩm
    if (existing) {
      existing.quantity = newQuantity;
    } else {
      cart.items.push({
        product: product._id,
        variantId: selectedVariantId,
        quantity
      });
    }

    // 7. Lưu xuống MongoDB
    await cart.save();

    return res.json({
      success: true,
      message: 'Đã thêm vào giỏ hàng.',
      itemCount: cart.items.reduce(
        (sum, item) => sum + item.quantity, 0
      )
    });

  } catch (error) {
    next(error);
  }
});



// PATCH /api/cart/items
router.patch('/items', async (req, res, next) => {
  try {
    const { productId, variantId = null } = req.body || {};
    const quantity = Number(req.body?.quantity);

    // 1. Kiểm tra dữ liệu
    if (
      !mongoose.isValidObjectId(productId) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    ) {
      return res.status(400).json({
        success: false,
        message: 'Sản phẩm hoặc số lượng không hợp lệ.'
      });
    }

    // 2. Tìm giỏ hàng của người đang đăng nhập
    const cart = await Cart.findOne({
      user: req.session.user.id
    });

    if (!cart) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy giỏ hàng.'
      });
    }

    // 3. Tìm đúng sản phẩm và phiên bản
    const item = cart.items.find(item =>
      String(item.product) === String(productId) &&
      (item.variantId || null) === (variantId || null)
    );

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Sản phẩm không có trong giỏ hàng.'
      });
    }

    // 4. Kiểm tra sản phẩm còn được bán
    const product = await Product.findOne({
      _id: productId,
      isActive: true
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Sản phẩm không còn được bán.'
      });
    }

    // 5. Kiểm tra tồn kho
    let stock = product.stock;

    if (item.variantId) {
      const variant = await ProductVariant.findOne({
        _id: item.variantId,
        productId: String(product._id),
        isActive: true
      });

      if (!variant) {
        return res.status(409).json({
          success: false,
          message: 'Phiên bản sản phẩm không còn khả dụng.'
        });
      }

      stock = variant.stock;
    }

    if (quantity > stock) {
      return res.status(409).json({
        success: false,
        message: 'Số lượng vượt quá tồn kho.'
      });
    }

    // 6. Cập nhật số lượng và lưu MongoDB
    item.quantity = quantity;
    await cart.save();

    return res.json({
      success: true,
      message: 'Đã cập nhật số lượng.',
      itemCount: cart.items.reduce(
        (sum, item) => sum + item.quantity, 0
      )
    });

  } catch (error) {
    next(error);
  }
});


// DELETE /api/cart/items
router.delete('/items', async (req, res, next) => {
  try {
    const { productId, variantId = null } = req.body || {};

    // 1. Kiểm tra mã sản phẩm
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Mã sản phẩm không hợp lệ.'
      });
    }

    // 2. Tìm giỏ hàng của người đang đăng nhập
    const cart = await Cart.findOne({
      user: req.session.user.id
    });

    if (!cart) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy giỏ hàng.'
      });
    }

    // 3. Tìm vị trí sản phẩm cần xóa
    const index = cart.items.findIndex(item =>
      String(item.product) === String(productId) &&
      (item.variantId || null) === (variantId || null)
    );

    if (index === -1) {
      return res.status(404).json({
        success: false,
        message: 'Sản phẩm không có trong giỏ hàng.'
      });
    }

    // 4. Xóa sản phẩm khỏi giỏ hàng
    cart.items.splice(index, 1);

    // 5. Lưu thay đổi vào MongoDB
    await cart.save();

    return res.json({
      success: true,
      message: 'Đã xóa sản phẩm khỏi giỏ hàng.',
      itemCount: cart.items.reduce(
        (sum, item) => sum + item.quantity, 0
      )
    });

  } catch (error) {
    next(error);
  }
});



// GET /api/cart
router.get('/', async (req, res, next) => {
  try {
    const cart = await Cart.findOne({
      user: req.session.user.id
    })
      .populate('items.product')
      .lean();

    if (!cart) {
      return res.json({
        success: true,
        data: {
          items: [],
          itemCount: 0,
          subtotal: 0
        }
      });
    }

    const items = await Promise.all(
      cart.items.map(async item => {
        const product = item.product;

        if (!product) {
          return {
            productId: null,
            variantId: item.variantId || null,
            quantity: item.quantity,
            available: false
          };
        }

        const variant = item.variantId
          ? await ProductVariant.findOne({
              _id: item.variantId,
              productId: String(product._id),
              isActive: true
            }).lean()
          : null;

        const unitPrice = variant
          ? variant.price
          : product.price;

        const stock = variant
          ? variant.stock
          : product.stock;

     

const available = Boolean(
  product.isActive &&
  (item.variantId ? Boolean(variant) : true) &&
  Number.isInteger(stock) &&
  stock >= item.quantity
);

        return {
          productId: String(product._id),
          variantId: item.variantId || null,
          name: product.name,
          variantName: variant?.variantName || 'Bản gốc',
         image:
          variant?.images?.[0] ||
          product.images?.[0] ||
          '/images/products/placeholder-1.svg',
          quantity: item.quantity,
          unitPrice,
          stock,
          available,
          lineTotal: available
            ? unitPrice * item.quantity
            : 0
        };
      })
    );

    return res.json({
      success: true,
      data: {
        items,
        itemCount: items.reduce(
          (sum, item) => sum + item.quantity, 0
        ),
        subtotal: items.reduce(
          (sum, item) => sum + (item.lineTotal || 0), 0
        )
      }
    });

  } catch (error) {
    next(error);
  }
});



module.exports = router;