const mongoose = require('mongoose');



const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: {
  type: String,
  default: ''
},
    variantId: { type: String, default: null },
    variantName: { type: String, default: 'Mặc định' },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: {
  type: Number,
  required: true,
  min: 1,
  validate: {
    validator: Number.isSafeInteger,
    message: "Số lượng đặt mua phải là số nguyên."
  }
}
  },
  { _id: false }
);




const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    
    
customerEmail: {
  type: String,
  required: true,
  trim: true,
  lowercase: true
},



checkoutRequestId: {
  type: String,
  trim: true,
  default: undefined
},


pointsUsed: {
  type: Number,
  default: 0,
  min: 0
},

pointsDiscount: {
  type: Number,
  default: 0,
  min: 0
},



payosDescription: {
  type: String,
  default: null
},

payosReference: {
  type: String,
  default: null
},

payosPaidAt: {
  type: Date,
  default: null
},

paidAt: {
  type: Date,
  default: null
},

refundedAt: {
  type: Date,
  default: null
},
    
    items: { type: [orderItemSchema], default: [] },

    subtotal: { type: Number, required: true, min: 0 },

    taxAmount: {
    type: Number,
    default: 0,
    min: 0
    },

    discountAmount: { type: Number, default: 0, min: 0 },
    shippingFee: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    discountCode: { type: String, default: null },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'shipping', 'completed', 'cancelled'],
      default: 'pending'
    },
    paymentMethod: { type: String, enum: ['cod', 'bank_transfer', 'other'], default: 'cod' },
    

    paymentStatus: { type: String, enum: ['unpaid', 'paid', 'refunded'], default: 'unpaid' },

   

payosOrderCode: {
  type: Number,
  unique: true,
  sparse: true
},

payosPaymentLinkId: {
  type: String,
  default: null
},

payosCheckoutUrl: {
  type: String,
  default: null
},

payosQrCode: {
  type: String,
  default: null
},

payosAccountNumber: {
  type: String,
  default: null
},

payosAccountName: {
  type: String,
  default: null
},

payosBin: {
  type: String,
  default: null
},



    shippingAddress: {
      recipientName: String,
      phone: String,
      addressLine: String,
      ward: String,
      district: String,
      province: {
  type: String,
  default: ''
},
    }
  },
  { timestamps: true, collection: 'orders' }
);


orderSchema.index(
  { checkoutRequestId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      checkoutRequestId: { $type: 'string' }
    }
  }
);


module.exports = mongoose.model('Order', orderSchema);
