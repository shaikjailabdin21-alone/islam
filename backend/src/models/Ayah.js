import mongoose from 'mongoose';

const ayahSchema = new mongoose.Schema({
  stableId: { type: String, required: true, unique: true },
  surahNumber: { type: Number, required: true, min: 1, max: 114, index: true },
  ayahNumber: { type: Number, required: true, min: 1 },
  arabicText: { type: String, required: true },
  juzNumbers: [{ type: Number, min: 1, max: 30 }],
}, { timestamps: true, strict: true });
ayahSchema.index({ surahNumber: 1, ayahNumber: 1 }, { unique: true });
export default mongoose.model('Ayah', ayahSchema);
