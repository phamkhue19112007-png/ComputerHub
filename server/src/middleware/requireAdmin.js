const mongoose = require("mongoose");
const User = require("../models/User");

async function requireAdmin(req, res, next) {
  try {
    const userId = req.session?.user?.id;

    if (
      !userId ||
      !mongoose.isValidObjectId(userId)
    ) {
      return res.status(401).json({
        success: false,
        message: "Bạn cần đăng nhập."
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
        message: "Bạn không có quyền quản trị."
      });
    }

    next();

  } catch (error) {
    next(error);
  }
}

module.exports = requireAdmin;