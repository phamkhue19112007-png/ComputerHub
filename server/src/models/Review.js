const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', trim: true },

    
images: {
  type: [String],
  default: []
},

videoUrl: {
  type: String,
  default: null
},


   editedAt: {
  type: Date,
  default: null
},

editHistory: {
  type: [
    {
      _id: false,
      rating: {
        type: Number,
        min: 1,
        max: 5
      },
      comment: {
        type: String,
        maxlength: 1000
      },
      editedAt: {
        type: Date,
        required: true
      }
    }
  ],
  default: []
},

isApproved: {
  type: Boolean,
  default: true
}


  },
  { timestamps: true, collection: 'reviews' }
);

reviewSchema.index({ user: 1, product: 1 }, { unique: true });

module.exports = mongoose.model('Review', reviewSchema);
