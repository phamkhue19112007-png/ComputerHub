
const mongoose = require('mongoose');

const discountCodeSchema = new mongoose.Schema({
  _id: {
    type: String,
    required: true
  },

  code: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
    unique: true
  },

  discountType: {
    type: String,
    enum: ['percentage', 'fixed'],
    required: true
  },

  value: {
    type: Number,
    required: true,
    min: 0
  },

  // Giữ trường cũ để tương thích dữ liệu ComputerHub
  discountValue: {
    type: Number,
    required: true,
    min: 0
  },

  usageLimit: {
    type: Number,
    required: true,
    min: 1
  },

  usedCount: {
    type: Number,
    default: 0,
    min: 0
  },

  isActive: {
    type: Boolean,
    default: true
  },

  kind: {
    type: String,
    enum: ['normal', 'special'],
    default: 'normal'
  },

  startsAt: {
    type: Date,
    default: null
  },

  endsAt: {
    type: Date,
    default: null
  },

  minOrderAmount: {
    type: Number,
    default: 0,
    min: 0
  },

  maxDiscountAmount: {
    type: Number,
    default: 0,
    min: 0
  },

  isDeleted: {
    type: Boolean,
    default: false
  }

}, {
  timestamps: true,
  collection: 'discountcodes'
});

module.exports = mongoose.model(
  'DiscountCode',
  discountCodeSchema
);
