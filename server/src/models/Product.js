const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    sku: { type: String, unique: true, sparse: true, trim: true, uppercase: true },
    description: { type: String, default: '' },
   price: {
  type: Number,
  required: true,
  min: 0,
  validate: {
    validator: Number.isFinite,
    message: "Giá sản phẩm không hợp lệ."
  }
},
    originalPrice: { type: Number, min: 0, default: null },
   stock: {
  type: Number,
  default: 0,
  min: 0,
  validate: {
    validator: Number.isSafeInteger,
    message: "Tồn kho phải là số nguyên không âm."
  }
},
    images: { type: [String], default: [] },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    brand: { type: String, default: '', trim: true },
    specs: { type: Map, of: String, default: {} },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true, collection: 'products' }
);

module.exports = mongoose.model('Product', productSchema);
