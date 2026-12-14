import mongoose from 'mongoose';
const schema = new mongoose.Schema({ code: { type: String, enum: ['en','te','ta','ml','hi','ur'], unique: true, required: true }, name: { type: String, required: true }, englishName: { type: String, required: true }, direction: { type: String, enum: ['ltr','rtl'], required: true }, enabled: { type: Boolean, default: true } }, { timestamps: true });
export default mongoose.model('Language', schema);
