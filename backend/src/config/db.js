import mongoose from 'mongoose';

export const DEFAULT_MONGODB_URI = 'mongodb://127.0.0.1:27017/quranverse30';

export function getMongoUri() {
  return process.env.MONGODB_URI?.trim() || DEFAULT_MONGODB_URI;
}

export async function connectDatabase(uri = getMongoUri()) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  return mongoose.connection;
}
