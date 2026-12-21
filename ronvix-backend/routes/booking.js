const express = require('express');
const router = express.Router();
const Booking = require('../models/Booking');

router.post('/book-refill', async (req, res) => {
  try {
    const newBooking = new Booking(req.body);
    await newBooking.save();
    res.status(201).json({ message: 'Booking successful!', booking: newBooking });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;