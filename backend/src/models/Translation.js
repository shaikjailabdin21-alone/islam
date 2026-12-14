import mongoose from 'mongoose';

const translationSchema = new mongoose.Schema({
  ayahId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ayah', required: true, index: true },
  language: { type: String, enum: ['en', 'te', 'ta', 'ml', 'hi', 'ur'], required: true },
  contentVersion: { type: String, required: true, default: '1' },
  text: { type: String, required: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContentSource' },
  generationMethod: { type: String, enum: ['human', 'ai'], required: true },
  status: { type: String, enum: ['pending', 'generating', 'generated_draft', 'pending_review', 'rejected', 'approved', 'published'], required: true },
  provider: String, model: String, promptVersion: String, reviewer: String, approvedAt: Date, publishedAt: Date,
}, { timestamps: true });
translationSchema.index({ ayahId: 1, language: 1, contentVersion: 1 }, { unique: true });
export default mongoose.model('Translation', translationSchema);
