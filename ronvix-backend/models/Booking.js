const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: true,          // This field must be provided
    trim: true                // Removes extra spaces
  },
  phone: {
    type: String,
    required: true,
    match: /^[0-9]{10}$/      // Optional: validate phone format
  },
  cylinderType: {
    type: String,
    required: true,
    enum: ['6kg', '13kg', '25kg', '50kg'] // Restrict to these values
  },
  deliveryAddress: {
    type: String,
    required: true
  },
  preferredDate: {
    type: Date,
    required: true
  },
  paymentMethod: {
    type: String,
    required: true,
    enum: ['Cash on Delivery', 'Mobile Money', 'Card']
  },
  status: {
    type: String,
    default: 'Pending',       // Default value when a new booking is created
    enum: ['Pending', 'Confirmed', 'Completed', 'Cancelled']
  },
  createdAt: {
    type: Date,
    default: Date.now         // Automatically set to current date/time
  }
});

// Create the model from the schema
const Booking = mongoose.model('Booking', bookingSchema);

module.exports = Booking;