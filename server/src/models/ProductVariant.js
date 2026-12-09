const mongoose = require('mongoose');

const productVariantSchema = new mongoose.Schema(
    {
       _id: {
         type: String,
        required: true
            },    
        productId:{type:String , required: true, index: true},
        sku:{type:String , required: true, index: true},
        variantName:{type:String, required: true, index: true},
        attributes: {
        color: { type: String },
        memory: { type: String },
        storage: { type: String },
        size: { type: String }
        },

        images: {
  type: [String],
  default: []
},

       price: {
  type: Number,
  required: true,
  index: true,
  min: 0,
  validate: {
    validator: Number.isFinite,
    message: "Giá sản phẩm không hợp lệ."
  }
},

stock: {
  type: Number,
  required: true,
  index: true,
  min: 0,
  validate: {
    validator: Number.isSafeInteger,
    message: "Tồn kho phải là số nguyên không âm."
  }
},
        isActive:{type: Boolean,required: true, index: true},

        createdAt:{type: Date, required: true, index: true},
        updatedAt:{type: Date, required: true, index: true},    
    },
    { timestamps: true }
);

module.exports = mongoose.model('ProductVariant', productVariantSchema);
