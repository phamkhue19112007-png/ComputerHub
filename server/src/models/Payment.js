const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true
    },

    orderId: {
      type: String,
      required: true,
      index: true,
      unique: true
    },

    method: {
      type: String,
      required: true,
      index: true
    },

    amount: {
      type: Number,
      required: true,
      index: true
    },

    status: {
      type: String,
      required: true,
      index: true
    },

    transactionId: {
      type: String,
      required: false,
      unique: true,
      sparse: true
    },

    paidAt: {
      type: String,
      required: false
    },

    createdAt: {
      type: Date,
      required: true,
      index: true
    },

    updatedAt: {
      type: Date,
      required: true,
      index: true
    }
  }
);

module.exports = mongoose.model('Payment', paymentSchema);