import mongoose from 'mongoose';

/**
 * Populates and validates Surah/Ayah coordinates and Language reference on
 * content documents before saving so records always remain aligned with Ayah.
 */
export async function syncAyahAndLanguageRefs(doc) {
  if (mongoose.connection.readyState !== 1) return;

  if (doc.ayahId && (doc.isNew || doc.isModified('ayahId') || doc.isModified('surahNumber') || doc.isModified('ayahNumber') || doc.surahNumber == null || doc.ayahNumber == null)) {
    const Ayah = mongoose.models.Ayah;
    if (Ayah) {
      const ayah = await Ayah.findById(doc.ayahId).select('surahNumber ayahNumber').lean();
      if (!ayah) {
        throw new Error(`Referenced Ayah ${doc.ayahId} does not exist.`);
      }
      if (doc.surahNumber == null) doc.surahNumber = ayah.surahNumber;
      if (doc.ayahNumber == null) doc.ayahNumber = ayah.ayahNumber;
      if (doc.surahNumber !== ayah.surahNumber || doc.ayahNumber !== ayah.ayahNumber) {
        throw new Error(`Reference ${doc.surahNumber}:${doc.ayahNumber} does not match Ayah ${ayah.surahNumber}:${ayah.ayahNumber}.`);
      }
    }
  }

  if (doc.language && !doc.languageId) {
    const Language = mongoose.models.Language;
    if (Language) {
      const langDoc = await Language.findOne({ code: doc.language }).select('_id').lean();
      if (langDoc) doc.languageId = langDoc._id;
    }
  }
}
