import mongoose from 'mongoose';

const referenceSchema = new mongoose.Schema({
  surahNumber: { type: Number, required: true, min: 1, max: 114 },
  ayahNumber: { type: Number, required: true, min: 1 },
}, { _id: false });

const juzSchema = new mongoose.Schema({
  number: { type: Number, required: true, unique: true, min: 1, max: 30 },
  start: { type: referenceSchema, required: true },
  end: { type: referenceSchema, required: true },
  ayahCount: { type: Number, required: true },
  ayahs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Ayah', required: true }],
  boundarySource: { type: String, required: true },
}, { timestamps: true, strict: true });

export default mongoose.model('Juz', juzSchema);
