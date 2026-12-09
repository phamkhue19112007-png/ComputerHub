const mongoose = require('mongoose');

const orderStatusHistorySchema = new mongoose.Schema(
    {
      _id: {
         type: String,
         required: true
            },     
        orderId:{type: String, required: true, index: true, unique: true},
        status:{type:String, required: true, index: true},  
        createdAt:{type: Date, required: true, index: true},
    },
);

module.exports = mongoose.model('OrderStatusHistory', orderStatusHistorySchema);
