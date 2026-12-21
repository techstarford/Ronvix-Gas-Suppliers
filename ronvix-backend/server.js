const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();


// Import routes
const bookingRoutes = require('./routes/booking');
const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const cartRoutes = require('./routes/cart');



const app = express();

// Middleware
app.use(cors());
app.use(express.json()); // Important: parses JSON request bodies


// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://ronvix_db_user:Mac7Pearls#.@ronvixcluster.yq73plz.mongodb.net/?appName=ronvixCluster';

// mongoose.connect(process.env.MONGODB_URI)
mongoose.connect(MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB'))
  .catch(err => console.error('❌ MongoDB connection error:', err));


// Connect to MongoDB
/* mongoose.connect('mongodb+srv://ronvix_db_user:Mac7Pearls#.@ronvixcluster.yq73plz.mongodb.net/?appName=ronvixCluster')
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('Could not connect to MongoDB', err));
 */

// Use routes
app.use('/api', bookingRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);


// Basic route for testing
app.get('/', (req, res) => {
  res.send('Ronvix Backend is running!');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});


