const mongoose = require('mongoose');

const loyaltyTransactionSchema = new mongoose.Schema(
    {
       _id: {
         type: String,
        required: true
            },      
       orderId: {
  type: String,
  required: true,
  index: true
},
       userId: {
  type: String,
  required: true,
  index: true
},
        type:{ type: String, required: true, index: true},  
        // points: "percentage" | "fixed",
            points: {
      type: Number,
      required: true
    },

debtPaid: {
  type: Number,
  default: 0,
  min: 0
},

        value:{type:Number, required: true, index: true},  
        createdAt:{type: Date, required: true, index: true},
    },
);


loyaltyTransactionSchema.index(
  { orderId: 1, type: 1 },
  { unique: true }
);


module.exports = mongoose.model('LoyaltyTransaction', loyaltyTransactionSchema);
