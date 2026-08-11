/**
 * TLS Workaround for Node.js 22+ with MongoDB Atlas
 * Node.js 22 uses OpenSSL 3.x which has stricter TLS defaults.
 * This is safe for development; remove in production with proper certs.
 */
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

/**
 * Server Entry Point
 * Connects to MongoDB and starts the Express server.
 */
require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/db');
const autoCloseExpiredItems = require('./utils/autoClose');

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    // Connect to MongoDB
    await connectDB();

    // Auto-close open items older than 30 days
    await autoCloseExpiredItems();
    // Schedule check every 1 hour
    setInterval(autoCloseExpiredItems, 60 * 60 * 1000);

    app.listen(PORT, () => {
        console.log(`\n🚀 Server running on port ${PORT}`);
        console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
        console.log(`   Match Threshold: ${process.env.MATCH_THRESHOLD || 0.3}\n`);
    });
};

startServer();
