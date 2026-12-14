import mongoose from 'mongoose';

const surahSchema = new mongoose.Schema({
  number: { type: Number, required: true, unique: true, min: 1, max: 114 },
  arabicName: { type: String, required: true },
  transliteration: String,
  ayahCount: { type: Number, required: true },
  revelationPlace: { type: String, enum: ['meccan', 'medinan'] },
}, { timestamps: true });

export default mongoose.model('Surah', surahSchema);
