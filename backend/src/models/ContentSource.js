import mongoose from 'mongoose';

const contentSourceSchema = new mongoose.Schema({
  name: { type: String, required: true },
  sourceUrl: { type: String, required: true },
  version: { type: String, required: true },
  language: { type: String, enum: ['ar', 'en', 'te', 'ta', 'ml', 'hi', 'ur'], required: true },
  license: { type: String, required: true },
  permissionEvidence: String,
  retrievedAt: { type: Date, required: true },
  verifiedBy: String,
  verifiedAt: Date,
}, { timestamps: true });
export default mongoose.model('ContentSource', contentSourceSchema);
