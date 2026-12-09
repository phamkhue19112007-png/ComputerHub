const mongoose = require('mongoose');

const discountUsageSchema = new mongoose.Schema(
    {
       _id: {
            type: String,
            required: true
            },   
             discountCodeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Discount",
        default: null
                        },
        orderId:{type: String, required: true, index: true, unique: true},
        userId:{type: String, required: true, index: true,  unique: true},
        discountAmount:{ type: Number, required: true, index: true},    
        createdAt:{type: Date, required: true, index: true},
    },
);

module.exports = mongoose.model('DiscountUsage', discountUsageSchema);
