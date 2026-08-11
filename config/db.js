/**
 * Database Configuration
 * Handles MongoDB connection via Mongoose, with automatic in-memory MongoDB fallback
 * if no active MongoDB instance is available.
 */
const mongoose = require('mongoose');

let mongoServerInstance = null;

const connectDB = async () => {
    let mongoUri = process.env.MONGO_URI;
    const isCloudUri = mongoUri && mongoUri.includes('mongodb+srv');

    if (isCloudUri) {
        try {
            const conn = await mongoose.connect(mongoUri, {
                tls: true,
                tlsAllowInvalidCertificates: true,
                serverSelectionTimeoutMS: 5000,
            });
            console.log(`✅ MongoDB connected (Cloud): ${conn.connection.host}`);
            return;
        } catch (err) {
            console.warn(`⚠️  MongoDB Cloud connection failed: ${err.message}`);
        }
    }

    // Try connecting to local MongoDB if specified
    if (mongoUri && !isCloudUri) {
        try {
            const conn = await mongoose.connect(mongoUri, {
                serverSelectionTimeoutMS: 3000,
            });
            console.log(`✅ MongoDB connected (Local): ${conn.connection.host}`);
            return;
        } catch (err) {
            console.warn(`⚠️  Local MongoDB connection failed (${err.message}). Falling back to In-Memory Server...`);
        }
    }

    // Fallback: Start an in-memory MongoDB instance
    console.log('🔄 Starting in-memory MongoDB server...');
    try {
        const { MongoMemoryServer } = require('mongodb-memory-server');
        mongoServerInstance = await MongoMemoryServer.create({
            binary: {
                version: '6.0.14',
            },
        });
        mongoUri = mongoServerInstance.getUri();
        process.env.MONGO_URI = mongoUri;

        const conn = await mongoose.connect(mongoUri);
        console.log(`✅ MongoDB connected (In-Memory Server): ${conn.connection.host}`);
    } catch (memErr) {
        console.error(`❌ Failed to start in-memory MongoDB server: ${memErr.message}`);
        process.exit(1);
    }
};

mongoose.connection.on('disconnected', () => {
    console.warn('⚠️  MongoDB disconnected.');
});

mongoose.connection.on('error', (err) => {
    console.error(`❌ MongoDB error: ${err.message}`);
});

module.exports = connectDB;
