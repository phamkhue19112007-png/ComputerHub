const mongoose = require('mongoose');

const ratingSchema = new mongoose.Schema(
    {
       _id: {
                type: String,
                required: true
            },    
        productId:{type:String, required: true, index: true,unique: true},
        userId:{type: String, required: true, index: true ,unique: true},
        rating:{type: Number, required: true, index: true},        
        createdAt:{type: Date, required: true, index: true},
        updatedAt:{type: Date, required: true, index: true}
    },
);

module.exports = mongoose.model('Rating', ratingSchema);
