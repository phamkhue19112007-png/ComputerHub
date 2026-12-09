
const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },

    // Null nghĩa là phiên bản mặc định
    variantId: {
      type: String,
      default: null
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 99,
      default: 1
    }
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true
    },

    items: {
      type: [cartItemSchema],
      default: []
    }
  },
  {
    timestamps: true,
    collection: 'carts'
  }
);

module.exports = mongoose.model('Cart', cartSchema);
