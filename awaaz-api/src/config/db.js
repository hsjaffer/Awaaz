// src/config/db.js - MongoDB connection + clean JSON serialization (Lab 3 & Lab 6)
const mongoose = require('mongoose');

mongoose.set('sanitizeFilter', true); // Defends against NoSQL operator injection ($ne, $regex)
mongoose.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    delete ret._id;
    return ret;
  },
});

async function connectDB(uri) {
  if (!uri) throw new Error('MONGO_URI is missing');
  await mongoose.connect(uri);
  return mongoose.connection;
}

module.exports = { connectDB };
