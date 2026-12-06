import mongoose from 'mongoose';
export async function connectDatabase(uri) {
    mongoose.set('strictQuery', true);
    return mongoose.connect(uri);
}
export async function disconnectDatabase() {
    await mongoose.disconnect();
}
