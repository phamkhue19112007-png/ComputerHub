const express = require("express");
const Product = require("../models/Product");
const Category = require("../models/Category");

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Order = require("../models/Order");

const { checkoutAddressData } = require("../services/addressBookService");

const Review = require("../models/Review");

const { randomBytes } = require("node:crypto");

const multer = require("multer");
const sharp = require("sharp");
const avatarUpload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 3,
    parts: 4
  }
});

const {
  issueAccountToken,
  requireAccountToken
} = require("../middleware/accountSecurity");

const {
  canReviewProduct,
  getPublicReviews,
  getRatingStatsMap,
} = require("../services/reviewService");

const Address = require("../models/Address");

const requireAdmin = require("../middleware/requireAdmin");

const router = express.Router();

const ProductVariant = require("../models/ProductVariant");

const asyncPage = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const accountLogin = asyncPage(async (req, res, next) => {
  const id = req.session?.user?.id;

  if (!id) return res.redirect("/login");

  const active = await User.exists({
    _id: id,
    isActive: true,
  });

  if (!active) {
    return res.status(403).send("Tài khoản không hoạt động.");
  }

  next();
});

function flashBack(req, res, message) {
  req.session.flash = message;
  return res.redirect("/profile");
}


router.post(
  "/profile",
  accountLogin,
  requireAccountToken,

  asyncPage(async (req, res) => {
    const userId = req.session.user.id;

    const fullName = String(
      req.body.full_name || ""
    ).trim().replace(/\s+/g, " ");

    const email = String(
      req.body.email || ""
    ).trim().toLowerCase();

    const phone = String(
      req.body.phone || ""
    ).trim();

    if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return res.status(400).send(
        "Họ tên hoặc email không hợp lệ."
      );
    }

    if (
      phone &&
      !/^(0\d{9}|\+84\d{9})$/.test(phone)
    ) {
      return res.status(400).send(
        "Số điện thoại không hợp lệ."
      );
    }

    const account = await User.findOne({
      _id: userId,
      isActive: true
    });

    if (!account) {
      return res.status(403).send(
        "Tài khoản không còn hoạt động."
      );
    }

    if (email !== account.email) {

      if (!account.passwordHash) {
  return res.status(403).send(
    'Bạn cần tạo mật khẩu trước khi đổi email.'
  );
}

      const currentPassword = String(
        req.body.current_password || ""
      );

      const correct = await bcrypt.compare(
        currentPassword,
        account.passwordHash
      );

      if (!correct) {
        return res.status(403).send(
          "Cần xác nhận mật khẩu hiện tại để đổi email."
        );
      }
    }

    try {
      const updated = await User.findOneAndUpdate(
        {
          _id: userId,
          isActive: true,
          passwordHash: account.passwordHash
        },
        {
          $set: {
            fullName,
            email,
            phone
          }
        },
        {
          new: true,
          runValidators: true
        }
      );

      if (!updated) {
        return res.status(409).send(
          "Tài khoản đã thay đổi. Vui lòng thử lại."
        );
      }

      req.session.user.full_name = updated.fullName;
      req.session.user.email = updated.email;

      return flashBack(
        req,
        res,
        "Đã cập nhật thông tin cá nhân."
      );

    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).send(
          "Email đã được sử dụng."
        );
      }

      throw error;
    }
  })
);



router.post(
  "/profile/password",
  accountLogin,
  requireAccountToken,

 asyncPage(async (req, res, next) => {
    const oldPassword = String(
      req.body.current_password || ""
    );

    const newPassword = String(
      req.body.new_password || ""
    );

    const confirmPassword = String(
      req.body.confirm_password || ""
    );

    if (
      newPassword.length < 8 ||
      Buffer.byteLength(newPassword, "utf8") > 72
    ) {
      return res.status(400).send(
        "Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte."
      );
    }




    if (newPassword !== confirmPassword) {
      return res.status(400).send(
        "Mật khẩu xác nhận không khớp."
      );
    }

    const account = await User.findOne({
      _id: req.session.user.id,
      isActive: true
    });




    if (!account) {
      return res.status(403).send(
        "Tài khoản không hoạt động."
      );
    }







    // Trường hợp 1: Tài khoản đã có mật khẩu
if (account.passwordHash) {

  const correct = await bcrypt.compare(
    oldPassword,
    account.passwordHash
  );

  if (!correct) {
    return res.status(403).send(
      "Mật khẩu hiện tại không đúng."
    );
  }

  const samePassword = await bcrypt.compare(
    newPassword,
    account.passwordHash
  );

  if (samePassword) {
    return res.status(400).send(
      "Mật khẩu mới phải khác mật khẩu hiện tại."
    );
  }

}

// Trường hợp 2: Tài khoản Google chưa có mật khẩu
else {

  const authenticatedAt = Number(
    req.session.googleAuthenticatedAt || 0
  );

  const validGoogleLogin =
    account.googleSub &&
    Number.isFinite(authenticatedAt) &&
    authenticatedAt > 0 &&
    authenticatedAt <= Date.now() &&
    Date.now() - authenticatedAt <= 5 * 60 * 1000;

  if (!validGoogleLogin) {
    return res.status(403).send(
      "Vui lòng đăng nhập lại bằng Google trước khi tạo mật khẩu."
    );
  }

}






    const passwordHash = await bcrypt.hash(
      newPassword,
      12
    );

    const result = await User.updateOne(
      {
        _id: account._id,
        isActive: true,
        passwordHash: account.passwordHash
      },
      {
        $set: {
          passwordHash
        },
        $inc: {
          authVersion: 1
        }
      }
    );

    if (result.matchedCount !== 1) {
      return res.status(409).send(
        "Tài khoản đã thay đổi. Vui lòng đăng nhập lại."
      );
    }

    return req.session.destroy(error => {
     if (error) return next(error);

      res.clearCookie("connect.sid");

      return res.redirect(303, "/login");
    });
  })
);


router.post(
  "/profile/avatar",
  accountLogin,

  (req, res, next) => {
    avatarUpload.single("avatar")(
      req,
      res,
      error => {
        if (error) {
          return res.status(400).send(
            "Ảnh không hợp lệ hoặc vượt quá 2 MiB."
          );
        }

        next();
      }
    );
  },

  requireAccountToken,

  asyncPage(async (req, res) => {
    if (!req.file) {
      return res.status(400).send(
        "Vui lòng chọn ảnh đại diện."
      );
    }

    let image;

    try {
      const source = sharp(req.file.buffer, {
        limitInputPixels: 12000000
      });

      const metadata = await source.metadata();

      if (
        !["jpeg", "png", "webp"].includes(
          metadata.format
        )
      ) {
        return res.status(400).send(
          "Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP."
        );
      }

      image = await source
        .rotate()
        .resize(256, 256, {
          fit: "cover",
          position: "centre"
        })
        .webp({
          quality: 80
        })
        .toBuffer();

    } catch {
      return res.status(400).send(
        "Không thể xử lý ảnh đại diện."
      );
    }

    if (image.length > 256 * 1024) {
      return res.status(400).send(
        "Ảnh sau khi xử lý vẫn quá lớn."
      );
    }

    const avatar =
      "data:image/webp;base64," +
      image.toString("base64");

    const result = await User.updateOne(
      {
        _id: req.session.user.id,
        isActive: true
      },
      {
        $set: {
          avatar
        }
      }
    );

    if (result.matchedCount !== 1) {
      return res.status(403).send(
        "Tài khoản không hoạt động."
      );
    }

    return flashBack(
      req,
      res,
      "Đã cập nhật ảnh đại diện."
    );
  })
);


router.post(
  "/profile/avatar/delete",
  accountLogin,
  requireAccountToken,

  asyncPage(async (req, res) => {
    const result = await User.updateOne(
      {
        _id: req.session.user.id,
        isActive: true
      },
      {
        $set: {
          avatar: ""
        }
      }
    );

    if (result.matchedCount !== 1) {
      return res.status(403).send(
        "Tài khoản không hoạt động."
      );
    }

    return flashBack(
      req,
      res,
      "Đã xóa ảnh đại diện."
    );
  })
);


router.post(
  "/profile/delete",
  accountLogin,
  requireAccountToken,

  asyncPage(async (req, res, next) => {
    const account = await User.findOne({
      _id: req.session.user.id,
      role: "customer",
      isActive: true
    });

    if (!account) {

      if (!account.passwordHash) {
  return res.status(403).send(
    'Bạn cần tạo mật khẩu trước khi xóa tài khoản.'
  );
}

      return res.status(403).send(
        "Không được phép xóa tài khoản này."
      );
    }

    const currentPassword = String(
      req.body.current_password || ""
    );

    const correct = await bcrypt.compare(
      currentPassword,
      account.passwordHash
    );

    if (!correct) {
      return res.status(403).send(
        "Mật khẩu xác nhận không đúng."
      );
    }

    const openOrder = await Order.exists({
      user: account._id,
      status: {
        $in: ["pending", "confirmed", "shipping"]
      }
    });

    if (openOrder) {
      return res.status(409).send(
        "Cần hoàn tất các đơn hàng đang xử lý trước khi xóa tài khoản."
      );
    }

    const result = await User.updateOne(
      {
        _id: account._id,
        role: "customer",
        isActive: true,
        passwordHash: account.passwordHash
      },
      {
        $set: {
          isActive: false,
          deletedAt: new Date()
        },
        $inc: {
          authVersion: 1
        }
      }
    );

    if (result.matchedCount !== 1) {
      return res.status(409).send(
        "Tài khoản đã thay đổi."
      );
    }

    return req.session.destroy(error => {
      if (error) return next(error);

      res.clearCookie("connect.sid");

      return res.redirect(303, "/");
    });
  })
);


router.post(
  "/profile/addresses",
  accountLogin,
  requireAccountToken,
  asyncPage(async (req, res) => {
    const userId = req.session.user.id;

    const label = String(req.body.label || "Nhà")
      .trim()
      .slice(0, 50);
    const recipientName = String(req.body.recipient_name || "").trim();
    const phone = String(req.body.phone || "").trim();
    const addressLine = String(req.body.address_line || "").trim();
    const province = String(req.body.province || "").trim();

    if (
      recipientName.length < 2 ||
      !/^(0\d{9}|\+84\d{9})$/.test(phone) ||
      addressLine.length < 10 ||
      !province
    ) {
      return res.status(400).send("Thông tin địa chỉ chưa hợp lệ.");
    }

    const hasAddress = await Address.exists({ user: userId });
    const isDefault = req.body.is_default === "on" || !hasAddress;

    const address = await Address.create({
      user: userId,
      label,
      recipientName,
      phone,
      addressLine,
      province,
      isDefault,
    });

    if (isDefault) {
      await Address.updateMany(
        { user: userId, _id: { $ne: address._id } },
        { $set: { isDefault: false } },
      );
    }

    return flashBack(req, res, "Đã lưu địa chỉ.");
  }),
);

router.post(
  "/profile/addresses/:id/default",
  accountLogin,
  requireAccountToken,
  asyncPage(async (req, res) => {
    const userId = req.session.user.id;

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).send("Mã địa chỉ không hợp lệ.");
    }

    const address = await Address.findOne({
      _id: req.params.id,
      user: userId,
    });

    if (!address) {
      return res.status(404).send("Không tìm thấy địa chỉ.");
    }

    await Address.updateMany({ user: userId }, { $set: { isDefault: false } });

    await Address.updateOne(
      { _id: address._id, user: userId },
      { $set: { isDefault: true } },
    );

    return flashBack(req, res, "Đã đặt địa chỉ mặc định.");
  }),
);

router.post(
  "/profile/addresses/:id/delete",
  accountLogin,
  requireAccountToken,
  asyncPage(async (req, res) => {
    const userId = req.session.user.id;

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).send("Mã địa chỉ không hợp lệ.");
    }

    const removed = await Address.findOneAndDelete({
      _id: req.params.id,
      user: userId,
    });

    if (!removed) {
      return res.status(404).send("Không tìm thấy địa chỉ.");
    }

    if (removed.isDefault) {
      const remaining = await Address.findOne({
        user: userId,
      }).sort({ createdAt: 1 });

      if (remaining) {
        await Address.updateOne(
          { _id: remaining._id, user: userId },
          { $set: { isDefault: true } },
        );
      }
    }

    return flashBack(req, res, "Đã xóa địa chỉ.");
  }),
);


router.get(
  "/admin/products",
  requireAdmin,
  asyncPage(async (req, res) => {
    const status = req.query.status || "active";

    let filter = { isActive: true };

    if (status === "hidden") {
      filter = { isActive: false };
    } else if (status === "all") {
      filter = {};
    }

    const products = await Product.find(filter)
      .populate("category", "name")
      .sort({ createdAt: -1 })
      .lean();

    const categories = await Category.find()
      .sort({ name: 1 })
      .lean();

    res.render("admin/product-manager", {
      title: "Quản lý sản phẩm - ComputerHub",
      products,
      categories,
      status,
    });
  }),
);


// Trang thêm sản phẩm - chỉ Admin
router.get("/admin/products/new", requireAdmin, async (req, res, next) => {
  try {
    const categories = await Category.find().sort({ name: 1 }).lean();

    res.render("admin/product-form", {
      title: "Thêm sản phẩm",
      categories,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const products = await Product.find({ isActive: true })
      .populate("category")
      .sort({ createdAt: -1 })
      .lean();

    const categoriesRaw = await Category.find().sort({ name: 1 }).lean();

    const ratingMap = await getRatingStatsMap(products.map((p) => p._id));

    const mappedProducts = products.map((p) => ({
      ...p,

      image:
        p.images && p.images.length > 0
          ? p.images[0]
          : "/images/products/placeholder-1.svg",

      base_price: p.price,

      short_description: p.description || "",

      category_name:
        p.category && p.category.name ? p.category.name : "Chưa phân loại",

      rating: ratingMap.get(String(p._id))?.average || 0,
      review_count: ratingMap.get(String(p._id))?.count || 0,

      sold_count: 0,

      is_new:
        p.createdAt &&
        Date.now() - new Date(p.createdAt).getTime() < 1000 * 60 * 60 * 24 * 30,
    }));

    const categories = categoriesRaw.map((c) => ({
      ...c,

      product_count: products.filter(
        (p) => p.category && String(p.category._id) === String(c._id),
      ).length,
    }));

    const newProducts = mappedProducts.slice(0, 8);

    const best = mappedProducts.filter((p) => p.isFeatured).slice(0, 8);

    const categorySections = categories.slice(0, 3).map((category) => ({
      category,
      products: mappedProducts
        .filter(
          (p) => p.category && String(p.category._id) === String(category._id),
        )
        .slice(0, 4),
    }));

    res.render("home", {
      newProducts,
      best,
      categories,
      categorySections,

      money: (value) => Number(value || 0).toLocaleString("vi-VN") + "đ",

      user: req.session.user || null,
      path: "/",
      flash: res.locals.flash,
      csrfToken: res.locals.csrfToken,
    });
  } catch (error) {
    next(error);
  }
});
//trang chủ

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

//danh sách sản phẩm
router.get("/products", async (req, res, next) => {
  try {
    const q = String(req.query.q || "")
      .trim()
      .slice(0, 80);

    const safeQuery = escapeRegex(q);
    const categorySlug = String(req.query.category || "").trim();
    const brand = String(req.query.brand || "").trim();
    const min =
      req.query.min !== undefined && req.query.min !== ""
        ? Number(req.query.min)
        : null;
    const max =
      req.query.max !== undefined && req.query.max !== ""
        ? Number(req.query.max)
        : null;
    const rating = String(req.query.rating || "").trim();
    const sort = String(req.query.sort || "name_asc");
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = 12;

    const filter = { isActive: true };

    if (q) {
      filter.$or = [
        { name: { $regex: safeQuery, $options: "i" } },
        { description: { $regex: safeQuery, $options: "i" } },
        { brand: { $regex: safeQuery, $options: "i" } },
      ];
    }

    if (categorySlug) {
      const selectedCategory = await Category.findOne({
        slug: categorySlug,
      }).lean();
      if (selectedCategory) {
        filter.category = selectedCategory._id;
      } else {
        // Nếu slug không tồn tại thì trả danh sách rỗng thay vì báo lỗi.
        filter.category = null;
      }
    }

    if (brand) {
      filter.brand = {
        $regex: `^${escapeRegex(brand.slice(0, 80))}$`,
        $options: "i",
      };
    }

    if (min !== null || max !== null) {
      filter.price = {};
      if (min !== null && Number.isFinite(min)) filter.price.$gte = min;
      if (max !== null && Number.isFinite(max)) filter.price.$lte = max;
    }

    let filteredRatingMap = null;

    const minRating = Number(rating);
    let ratingMapAll = null;

    if (
      rating &&
      Number.isInteger(minRating) &&
      minRating >= 1 &&
      minRating <= 5
    ) {
      ratingMapAll = await getRatingStatsMap();

      filter._id = {
        $in: [...ratingMapAll.entries()]
          .filter(([, stats]) => stats.average >= minRating)
          .map(([id]) => new mongoose.Types.ObjectId(id)),
      };
    }

    const sortMap = {
      name_asc: { name: 1 },
      name_desc: { name: -1 },
      price_asc: { price: 1 },
      price_desc: { price: -1 },
    };

    const [productsRaw, total, categoriesRaw, brandsRaw] = await Promise.all([
      Product.find(filter)
        .populate("category")
        .sort(sortMap[sort] || sortMap.name_asc)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
      Category.find().sort({ name: 1 }).lean(),
      Product.distinct("brand", { isActive: true }),
    ]);

    const ratingMap =
      ratingMapAll || (await getRatingStatsMap(productsRaw.map((p) => p._id)));

    const products = productsRaw.map((p) => ({
      ...p,
      id: String(p._id),
      image: p.images?.[0] || "/images/products/placeholder-1.svg",
      base_price: p.price,
      short_description: p.description || "",
      category_name: p.category?.name || "Chưa phân loại",

      rating: ratingMap.get(String(p._id))?.average || 0,
      review_count: ratingMap.get(String(p._id))?.count || 0,

      sold_count: 0,
      is_new:
        p.createdAt &&
        Date.now() - new Date(p.createdAt).getTime() < 1000 * 60 * 60 * 24 * 30,
    }));

    const categories = categoriesRaw.map((c) => ({
      ...c,
      id: String(c._id),
    }));

    const brands = brandsRaw
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "vi"))
      .map((item) => ({ brand: item }));

    const pages = Math.max(Math.ceil(total / limit), 1);

    res.render("products", {
      products,
      total,
      page,
      pages,
      categories,
      brands,
      filters: {
        q,
        category: categorySlug,
        brand,
        min: req.query.min || "",
        max: req.query.max || "",
        rating,
        sort,
        page,
      },
      money: (value) => Number(value || 0).toLocaleString("vi-VN") + "đ",
      user: req.session?.user || null,
      path: "/products",
      flash: res.locals.flash || null,
      csrfToken: res.locals.csrfToken || "",
    });
  } catch (error) {
    next(error);
  }
});

//chi tiết sản phẩm
router.get("/products/:slug", async (req, res, next) => {
  try {
    const productRaw = await Product.findOne({
      slug: req.params.slug,
      isActive: true,
    })
      .populate("category")
      .lean();

    if (!productRaw) {
      return res.status(404).render("404", {
        message: "Không tìm thấy sản phẩm",
        user: req.session.user || null,
        path: req.path,
        flash: res.locals.flash,
        csrfToken: res.locals.csrfToken,
      });
    }

    const variantsRaw = await ProductVariant.find({
      productId: String(productRaw._id),
      isActive: true,
    })
      .sort({ price: 1 })
      .lean();

    const hasAnyVariants = Boolean(
      await ProductVariant.exists({
        productId: String(productRaw._id),
      }),
    );

    if (!productRaw) {
      return res.status(404).render("404", {
        message: "Không tìm thấy sản phẩm",
        user: req.session.user || null,
        path: req.path,
        flash: res.locals.flash,
        csrfToken: res.locals.csrfToken,
      });
    }

    const product = {
      ...productRaw,

      id: String(productRaw._id),

      base_price: productRaw.price,

      short_description: productRaw.description || "",

      long_description: productRaw.description || "",

      category_name: productRaw.category?.name || "Chưa phân loại",

      category_slug: productRaw.category?.slug || "",

      images: productRaw.images?.length
        ? productRaw.images.map((url) => ({ url }))
        : [
            { url: "/images/products/placeholder-1.svg" },
            { url: "/images/products/placeholder-2.svg" },
            { url: "/images/products/placeholder-3.svg" },
          ],

      variants: [
        {
          id: String(productRaw._id),
          name: "Bản gốc",
          price: productRaw.price,
          stock: productRaw.stock,
          sku: productRaw.sku || "N/A",
          images: Array.isArray(productRaw.images)
            ? productRaw.images
                .map((img) => (typeof img === "string" ? img : img?.url))
                .filter(Boolean)
            : [],
          attributes: {},
        },

        ...variantsRaw.map((v) => ({
          id: String(v._id),
          name: v.variantName,
          price: v.price,
          stock: v.stock,
          sku: v.sku,
          images: Array.isArray(v.images)
            ? v.images
                .map((img) => (typeof img === "string" ? img : img?.url))
                .filter(Boolean)
            : [],
          attributes: v.attributes || {},
        })),
      ],

      is_new:
        productRaw.createdAt &&
        Date.now() - new Date(productRaw.createdAt).getTime() <
          1000 * 60 * 60 * 24 * 30,
    };

    const reviews = await getPublicReviews(productRaw._id);

    const ratingSummary = {
      count: reviews.length,
      average: reviews.length
        ? reviews.reduce((sum, review) => sum + review.rating, 0) /
          reviews.length
        : 0,
    };

    const currentUserId = req.session?.user?.id;

    const eligible = currentUserId
      ? await canReviewProduct(currentUserId, productRaw._id)
      : false;



      const myReview = currentUserId
  ? await Review.findOne({
      user: currentUserId,
      product: productRaw._id
    })
      .select("rating comment isApproved")
      .lean()
  : null;

const alreadyReviewed = Boolean(myReview);

const canReview = eligible && !alreadyReviewed;

const canEditReview =
  eligible &&
  alreadyReviewed &&
  myReview.isApproved === true;

if (
  (canReview || canEditReview) &&
  !req.session.reviewCsrfToken
) {
  req.session.reviewCsrfToken =
    randomBytes(24).toString("hex");
}

const reviewToken =
  canReview || canEditReview
    ? req.session.reviewCsrfToken
    : "";

    console.log(
      "[KIEM TRA PHIEN BAN]",
      product.slug,
      product.variants.map((v) => v.name),
    );

    const relatedRaw = productRaw.category?._id
      ? await Product.find({
          _id: { $ne: productRaw._id },
          category: productRaw.category._id,
          isActive: true,
        })
          .sort({ createdAt: -1 })
          .limit(4)
          .lean()
      : [];

    const relatedRatingMap = await getRatingStatsMap(
      relatedRaw.map((p) => p._id),
    );

    const related = relatedRaw.map((p) => ({
      ...p,
      id: String(p._id),
      image: p.images?.[0] || "/images/products/placeholder-1.svg",
      base_price: p.price,
      short_description: p.description || "",
      category_name: product.category_name,
      rating: relatedRatingMap.get(String(p._id))?.average || 0,
      review_count: relatedRatingMap.get(String(p._id))?.count || 0,
      sold_count: 0,
      is_new:
        p.createdAt &&
        Date.now() - new Date(p.createdAt).getTime() < 1000 * 60 * 60 * 24 * 30,
    }));

   res.render("product-detail", {
  product,

  canReview,
  canEditReview,
  myReview,
  alreadyReviewed,
  reviewToken,

      reviewSuccess: req.query.review === "success",

      ratingSummary,
      reviews,

      

      related,
      //related:related, bên trái tự tạo trùng tên cho dễ để giữ dữ liệu truyền về

      user: req.session.user || null,
      path: req.path,
      flash: res.locals.flash,
      csrfToken: res.locals.csrfToken,
      //session là cái hộp chứa những thứ bên trong nó như thuộc tính, req gửi đi, res gửi phản hồi

      money: (value) => Number(value || 0).toLocaleString("vi-VN") + "đ",

      dateTime: (value) =>
        value ? new Date(value).toLocaleString("vi-VN") : "",
    });
  } catch (error) {
    next(error);
  }
});

router.get("/profile", async (req, res, next) => {
  try {
    const userId = req.session?.user?.id;

    if (!userId) {
      return res.redirect("/login");
    }

    const account = await User.findById(userId).lean();

    if (!account || !account.isActive) {
      return res.status(403).send("Tài khoản không hoạt động.");
    }

    const [savedAddresses, purchases] = await Promise.all([
      Address.find({ user: account._id }).sort({ isDefault: -1 }).lean(),

      Order.find({ user: account._id })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    const eligibleProductIds = [
      ...new Set(
        purchases
          .filter(
            (order) =>
              order.status === "completed" && order.paymentStatus === "paid",
          )
          .flatMap((order) => order.items.map((item) => String(item.product))),
      ),
    ].filter((id) => mongoose.isValidObjectId(id));

    const eligibleProducts = await Product.find({
      _id: { $in: eligibleProductIds },
      isActive: true,
    })
      .select("_id slug")
      .lean();

    const productSlugById = new Map(
      eligibleProducts.map((product) => [String(product._id), product.slug]),
    );

    const reviewableIds = [
      ...new Set(
        purchases
          .filter((o) => o.status === "completed" && o.paymentStatus === "paid")
          .flatMap((o) => o.items.map((i) => String(i.product))),
      ),
    ].filter((id) => mongoose.isValidObjectId(id));

    const [reviewableProducts, existingReviews] = await Promise.all([
      Product.find({
        _id: { $in: reviewableIds },
        isActive: true,
      })
        .select("_id slug")
        .lean(),

      Review.find({
        user: account._id,
      })
        .select("product")
        .lean(),
    ]);

    const slugById = new Map(
      reviewableProducts.map((p) => [String(p._id), p.slug]),
    );

    const reviewedIds = new Set(existingReviews.map((r) => String(r.product)));

    res.render("profile", {
     profile: {
  full_name: account.fullName || account.email,
  email: account.email,
  phone: account.phone || "",
  avatar: account.avatar || "",
  created_at: account.createdAt,
  loyalty_points: Number(account.loyaltyPoints || 0)
},

accountToken: issueAccountToken(req),

      hasPassword: Boolean(account.passwordHash),

      addresses: savedAddresses.map((a) => ({
        id: String(a._id),
        label: a.label,
        recipient_name: a.recipientName,
        phone: a.phone,
        address_line: [a.addressLine, a.ward, a.district, a.province]
          .filter(Boolean)
          .join(", "),
        is_default: Boolean(a.isDefault),

        address_line_raw: a.addressLine,
        province: a.province || "",
        ward: a.ward || "",
        district: a.district || "",
      })),

      orders: purchases.map((o) => ({
        order_number: String(o._id),
        created_at: o.createdAt,

        items: o.items.map((i) => ({
          product_name: i.name,
          variant_name: i.variantName || "Mặc định",
          quantity: i.quantity,

          review_url:
            o.status === "completed" &&
            o.paymentStatus === "paid" &&
            slugById.has(String(i.product)) &&
            !reviewedIds.has(String(i.product))
              ? "/products/" +
                encodeURIComponent(slugById.get(String(i.product))) +
                "#reviews"
              : null,
        })),

        total: o.totalAmount,
        status: o.status,
      })),

      POINT_VALUE_VND: 1000,
      money: (v) => `${Number(v || 0).toLocaleString("vi-VN")}đ`,
      dateTime: (v) => (v ? new Date(v).toLocaleString("vi-VN") : ""),
    });
  } catch (error) {
    next(error);
  }
});

router.get(
  "/admin/users",
  accountLogin,
  requireAdmin,
  asyncPage(async (req, res) => {
    const users = await User.aggregate([
      {
        $match: {
          role: "customer",
          deletedAt: null
        }
      },
      {
        $sort: {
          createdAt: -1
        }
      },
      {
        $project: {
          fullName: 1,
          email: 1,
          isActive: 1,
          createdAt: 1,

          hasPassword: {
            $ne: [
              { $ifNull: ["$passwordHash", ""] },
              ""
            ]
          }
        }
      }
    ]);

    return res.render("admin/users", {
      users,
      accountToken: issueAccountToken(req),

      dateTime: value =>
        value
          ? new Date(value).toLocaleString("vi-VN")
          : ""
    });
  })
);

router.post(
  "/admin/users/:id/delete",
  accountLogin,
  requireAdmin,
  requireAccountToken,

  asyncPage(async (req, res) => {
    const id = req.params.id;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).send(
        "Mã tài khoản không hợp lệ."
      );
    }

    const openOrder = await Order.exists({
      user: id,
      status: {
        $in: ["pending", "confirmed", "shipping"]
      }
    });

    if (openOrder) {
      return res.status(409).send(
        "Khách hàng vẫn còn đơn hàng đang xử lý."
      );
    }

    const result = await User.updateOne(
      {
        _id: id,
        role: "customer",
        deletedAt: null
      },
      {
        $set: {
          isActive: false,
          deletedAt: new Date()
        },
        $inc: {
          authVersion: 1
        }
      }
    );

    if (result.matchedCount !== 1) {
      return res.status(404).send(
        "Không tìm thấy tài khoản khách hàng."
      );
    }

    req.session.flash =
      "Đã xóa tài khoản khách hàng.";

    return res.redirect(303, "/admin/users");
  })
);

router.get("/admin", requireAdmin, async (req, res, next) => {
  try {
    const activeAdmin = await User.exists({
      _id: req.session.user.id,
      role: "admin",
      isActive: true,
    });

    if (!activeAdmin) {
      return res.status(403).send("Không có quyền quản trị.");
    }

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [users, newUsers, orders, revenueRows, recent, sellers] =
      await Promise.all([
        User.countDocuments({
  role: "customer",
  deletedAt: null
}),

        User.countDocuments({
  role: "customer",
  deletedAt: null,
  createdAt: { $gte: since }
}),

        Order.countDocuments(),

        Order.aggregate([
          {
            $match: {
              paymentStatus: "paid",
              status: { $ne: "cancelled" },
            },
          },
          {
            $group: {
              _id: null,
              total: { $sum: "$totalAmount" },
            },
          },
        ]),

        Order.find()
          .sort({ createdAt: -1 })
          .limit(8)
          .populate("user", "fullName email")
          .lean(),

        Order.aggregate([
          {
            $match: {
              status: "completed",
              paymentStatus: "paid",
            },
          },
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.name",
              qty: { $sum: "$items.quantity" },
            },
          },
          { $sort: { qty: -1 } },
          { $limit: 8 },
        ]),
      ]);

    res.render("admin/dashboard", {
      stats: {
        users,
        newUsers,
        orders,
        revenue: revenueRows[0]?.total || 0,
      },

      best: sellers.map((p) => ({
        product_name: p._id || "Sản phẩm",
        qty: p.qty,
      })),

      recentOrders: recent.map((o) => ({
        id: String(o._id),
        order_number: String(o._id),
        buyer: o.user?.fullName || o.customerEmail || "Khách hàng",
        created_at: o.createdAt,
        total: o.totalAmount,
        status: o.status,
      })),

      money: (v) => `${Number(v || 0).toLocaleString("vi-VN")}đ`,

      dateTime: (v) => (v ? new Date(v).toLocaleString("vi-VN") : ""),
    });
  } catch (error) {
    next(error);
  }
});

/*
 * Admin: danh sách đơn hàng
 * Dùng lại trang quản lý đang hoạt động
 */
router.get("/admin/orders", requireAdmin, (req, res) => {
  return res.redirect("/api/orders/manage");
});

/*
 * Admin: xem chi tiết một đơn hàng
 * Chỉ đọc dữ liệu MongoDB, không chỉnh sửa đơn
 */
router.get("/admin/orders/:id", requireAdmin, async (req, res, next) => {
  try {
    // Xác minh lại quyền admin từ MongoDB
    const activeAdmin = await User.exists({
      _id: req.session.user.id,
      role: "admin",
      isActive: true,
    });

    if (!activeAdmin) {
      return res.status(403).send("Không có quyền quản trị.");
    }

    // Kiểm tra mã đơn có hợp lệ không
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).send("Mã đơn không hợp lệ.");
    }

    // Lấy một đơn và tài khoản khách đã đặt đơn
    const order = await Order.findById(req.params.id)
      .populate("user", "fullName email")
      .lean();

    if (!order) {
      return res.status(404).send("Không tìm thấy đơn hàng.");
    }

    // Đưa dữ liệu sang giao diện EJS
    return res.render("admin/order-detail", {
      order,

      money: (value) => `${Number(value || 0).toLocaleString("vi-VN")}đ`,

      dateTime: (value) =>
        value ? new Date(value).toLocaleString("vi-VN") : "",
    });
  } catch (error) {
    next(error);
  }
});

router.get("/cart", (req, res) => {
  res.render("cart", {
    title: "Giỏ hàng - ComputerHub",
  });
});

// GET /checkout

router.get(
  "/checkout",
  accountLogin,
  asyncPage(async (req, res) => {
    const userId = req.session?.user?.id;

    const { addresses, defaultAddress } = await checkoutAddressData(userId);

    return res.render("checkout", {
      title: "Thanh toán - ComputerHub",
      addresses,
      defaultAddress,
    });
  }),
);

router.get(
  "/admin/analytics",
  requireAdmin,

  asyncPage(async (req, res) => {
    const modes = new Set([
      "year",
      "quarter",
      "month",
      "week"
    ]);

    const requestedMode = String(
      req.query.mode || "month"
    );

    const mode = modes.has(requestedMode)
      ? requestedMode
      : "month";

    const start = String(req.query.start || "");
    const end = String(req.query.end || "");

    function parseDate(value) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return null;
      }

      const date = new Date(
        value + "T00:00:00+07:00"
      );

      if (!Number.isFinite(date.getTime())) {
        return null;
      }

      const localDate = new Date(
        date.getTime() + 7 * 60 * 60 * 1000
      ).toISOString().slice(0, 10);

      return localDate === value ? date : null;
    }

    const startDate = start
      ? parseDate(start)
      : null;

    const endDate = end
      ? parseDate(end)
      : null;

    if (
      (start && !startDate) ||
      (end && !endDate) ||
      (startDate && endDate && startDate > endDate)
    ) {
      return res.status(400).send(
        "Khoảng thời gian không hợp lệ."
      );
    }

    const filter = {
      paymentStatus: "paid",
      status: { $ne: "cancelled" }
    };

    if (startDate || endDate) {
      filter.createdAt = {};

      if (startDate) {
        filter.createdAt.$gte = startDate;
      }

      if (endDate) {
        filter.createdAt.$lt = new Date(
          endDate.getTime() + 86400000
        );
      }
    }

    const dateTrunc = {
      date: "$createdAt",
      unit: mode,
      timezone: "Asia/Ho_Chi_Minh"
    };

    if (mode === "week") {
      dateTrunc.startOfWeek = "monday";
    }

    const result = await Order.aggregate([
      {
        $match: filter
      },
      {
        $project: {
          period: {
            $dateTrunc: dateTrunc
          },
          totalAmount: 1,
          quantity: {
            $sum: "$items.quantity"
          },
          productIds: "$items.product"
        }
      },
      {
        $group: {
          _id: "$period",
          orders: { $sum: 1 },
          revenue: { $sum: "$totalAmount" },
          products: { $sum: "$quantity" },
          productGroups: {
            $push: "$productIds"
          }
        }
      },
      {
        $project: {
          orders: 1,
          revenue: 1,
          products: 1,
          types: {
            $size: {
              $reduce: {
                input: "$productGroups",
                initialValue: [],
                in: {
                  $setUnion: [
                    "$$value",
                    "$$this"
                  ]
                }
              }
            }
          }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    const rows = result.map(row => ({
      label: new Date(row._id).toLocaleDateString(
        "vi-VN",
        {
          timeZone: "Asia/Ho_Chi_Minh"
        }
      ),
      orders: row.orders,
      revenue: row.revenue,
      products: row.products,
      types: row.types,
      profit: null
    }));

    return res.render("admin/analytics", {
      mode,
      start,
      end,
      rows,
      money: value =>
        Number(value || 0)
          .toLocaleString("vi-VN") + "đ"
    });
  })
);

// Trang theo dõi vận chuyển của khách hàng

router.get(
  "/orders/:id/tracking",

  accountLogin,

  asyncPage(async (req, res) => {

    const userId = req.session.user.id;

    const orderId = String(req.params.id);

    if (!/^[a-fA-F0-9]{24}$/.test(orderId)) {
      return res.status(400).send(
        "Mã đơn hàng không hợp lệ."
      );
    }

    const order = await Order.findOne({
      _id: orderId,
      user: userId
    })
      .select(
        "status paymentStatus createdAt updatedAt"
      )
      .lean();

    if (!order) {
      return res.status(404).send(
        "Không tìm thấy đơn hàng của bạn."
      );
    }

    res.set("Cache-Control", "no-store");

    if (req.query.state === "1") {
      return res.json({
        success: true,
        status: order.status,
        paymentStatus: order.paymentStatus
      });
    }

    return res.render("tracking", {
      title: "Theo dõi đơn hàng - ComputerHub",

      orderId: String(order._id),

      orderStatus: order.status,

      createdAt: order.createdAt
    });

  })
);

module.exports = router;
