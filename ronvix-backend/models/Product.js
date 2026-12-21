const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  category: {
    type: String,
    required: true,
    enum: [
      'accessory',
      'cylinder',
      'cooking equipment',
      'safety equipment',
      'oxygen cylinder',
      'outdoor',
      'heating'
    ]
  },
  imageUrl: {
    type: String,
    default: ''  // path to image file, can be empty initially
  },
  inStock: {
    type: Boolean,
    default: true
  },
  // Optional fields from your accessories page (like discount, best seller)
  isBestSeller: {
    type: Boolean,
    default: false
  },
  discount: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Product = mongoose.model('Product', productSchema);
module.exports = Product;