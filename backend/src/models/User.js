import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['user', 'admin', 'reviewer'], default: 'user' },
  preferredLanguage: { type: String, enum: ['en', 'te', 'ta', 'ml', 'hi', 'ur'], default: 'en' },
  preferredContentLanguage: { type: String, enum: ['en', 'te', 'ta', 'ml', 'hi', 'ur'], default: 'en' },
}, { timestamps: true });
export default mongoose.model('User', userSchema);
