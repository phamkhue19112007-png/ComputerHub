const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
   
   
    passwordHash: {
  type: String,
  default: null,
  required: function () {
    return !this.googleSub;
  }
},

googleSub: {
  type: String,
  unique: true,
  sparse: true
},
   

   phone: {
  type: String,
  trim: true,
  default: ""
},

avatar: {
  type: String,
  default: ""
},

deletedAt: {
  type: Date,
  default: null
},

authVersion: {
  type: Number,
  default: 0,
  min: 0
},

    role: { type: String, enum: ['customer', 'admin'],  default: 'customer' },
    isActive: { type: Boolean, default: true },
    
    loyaltyPoints: {
  type: Number,
  default: 0,
  min: 0
},

loyaltyDebtPoints: {
  type: Number,
  default: 0,
  min: 0
}

  },
  { timestamps: true, collection: 'users' }
);

module.exports = mongoose.model('User', userSchema);
