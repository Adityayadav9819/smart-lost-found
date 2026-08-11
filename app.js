/**
 * Express Application Setup
 *
 * Configures all middleware, security layers, session management,
 * view engine, static files, routes, and error handling.
 */
require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const csrf = require('csurf');
const morgan = require('morgan');
const flash = require('connect-flash');
const expressLayouts = require('express-ejs-layouts');
const rateLimit = require('express-rate-limit');

const errorHandler = require('./middleware/errorHandler');
const xssSanitizer = require('./middleware/xssMiddleware');

const app = express();

// Trust the first proxy (required for Render, Heroku, etc.)
// Without this, secure cookies won't work behind their reverse proxy
app.set('trust proxy', 1);

/* ═══════════════════════════════════════════
   Security Middleware
   ═══════════════════════════════════════════ */
app.use(
    helmet({
        contentSecurityPolicy: false, // Allow inline styles/scripts for EJS
        crossOriginEmbedderPolicy: false,
    })
);
app.use(mongoSanitize());
app.use(xssSanitizer());

// Global Rate Limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: process.env.NODE_ENV === 'production' ? 100 : 10000, // Higher limit for development
    skip: (req) => process.env.NODE_ENV !== 'production',
    standardHeaders: 'draft-7', // draft-6: `RateLimit-*` headers; draft-7: combined `RateLimit` header
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers.
    message: 'Too many requests from this IP, please try again after 15 minutes',
});
app.use(limiter);

/* ═══════════════════════════════════════════
   Logging
   ═══════════════════════════════════════════ */
if (process.env.NODE_ENV !== 'production') {
    app.use(morgan('dev'));
}

/* ═══════════════════════════════════════════
   Body Parsing & Static Files
   ═══════════════════════════════════════════ */
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const mongoose = require('mongoose');

/* ═══════════════════════════════════════════
   Session Configuration
   ═══════════════════════════════════════════ */
app.use(
    session({
        secret: process.env.SESSION_SECRET || 'fallback-secret-change-me',
        resave: false,
        saveUninitialized: false,
        store: MongoStore.create({
            clientPromise: new Promise((resolve) => {
                if (mongoose.connection.readyState === 1) {
                    return resolve(mongoose.connection.getClient());
                }
                mongoose.connection.once('open', () => {
                    resolve(mongoose.connection.getClient());
                });
            }),
            ttl: 24 * 60 * 60, // 1 day
        }),
        cookie: {
            secure: process.env.NODE_ENV === 'production',
            httpOnly: true,
            maxAge: 24 * 60 * 60 * 1000, // 1 day
            sameSite: 'lax',
        },
    })
);

/* ═══════════════════════════════════════════
   Flash Messages
   ═══════════════════════════════════════════ */
app.use(flash());

/* ═══════════════════════════════════════════
   CSRF Protection
   ═══════════════════════════════════════════ */
app.use(csrf());

/* ═══════════════════════════════════════════
   Global Template Variables
   ═══════════════════════════════════════════ */
app.use(async (req, res, next) => {
    res.locals.csrfToken = req.csrfToken();
    res.locals.currentUser = req.session ? (req.session.user || null) : null;
    res.locals.success = req.flash('success');
    res.locals.error = req.flash('error');

    // Default scope & institution locals
    res.locals.activeScope = 'all';
    res.locals.userInstitution = '';
    res.locals.isInstitutionalUser = false;

    if (req.session.user) {
        try {
            const Message = require('./models/Message');
            const Claim = require('./models/Claim');
            const User = require('./models/User');
            const { getBadgeForPoints } = require('./utils/reputation');

            // Fetch latest user record to guarantee userType & institutionName sync
            const userDoc = await User.findById(req.session.user._id).select('name email role userType institutionName reputationPoints').lean();

            if (userDoc) {
                let isInst = userDoc.userType === 'institutional';
                let instName = userDoc.institutionName || '';

                // Auto-promote @ves.ac.in emails to institutional account status
                if (userDoc.email && userDoc.email.toLowerCase().endsWith('@ves.ac.in')) {
                    isInst = true;
                    if (!instName) {
                        instName = 'VES College of Arts, Science & Commerce (Autonomous)';
                    }

                    if (userDoc.userType !== 'institutional' || !userDoc.institutionName) {
                        await User.updateOne(
                            { _id: userDoc._id },
                            { userType: 'institutional', institutionName: instName }
                        ).catch(() => {});
                    }
                }

                req.session.user.userType = isInst ? 'institutional' : (userDoc.userType || 'individual');
                req.session.user.institutionName = instName;

                res.locals.currentUser = req.session.user;
                res.locals.userInstitution = instName;
                res.locals.isInstitutionalUser = isInst;
                res.locals.userBadge = getBadgeForPoints(userDoc.reputationPoints || 0);
                res.locals.userReputation = userDoc.reputationPoints || 0;
            } else {
                res.locals.currentUser = req.session.user;
                res.locals.userBadge = { emoji: '🌱', label: 'Newcomer' };
                res.locals.userReputation = 0;
            }

            res.locals.unreadMessageCount = await Message.countDocuments({
                receiver: req.session.user._id,
                isRead: false,
            });

            // Pending claims on user's items
            const Item = require('./models/Item');
            const myItemIds = (await Item.find({ createdBy: req.session.user._id, isDeleted: false }).select('_id').lean()).map(i => i._id);
            res.locals.pendingClaimCount = await Claim.countDocuments({ item: { $in: myItemIds }, status: 'pending' });

            // Unread notifications & recent notifications list
            const Notification = require('./models/Notification');
            res.locals.unreadNotificationCount = await Notification.countDocuments({
                user: req.session.user._id,
                isRead: false,
            });
            res.locals.userNotifications = await Notification.find({
                user: req.session.user._id,
            })
                .sort({ createdAt: -1 })
                .limit(8)
                .lean();
        } catch (e) {
            res.locals.unreadMessageCount = 0;
            res.locals.pendingClaimCount = 0;
            res.locals.unreadNotificationCount = 0;
            res.locals.userNotifications = [];
            res.locals.userBadge = { emoji: '🌱', label: 'Newcomer' };
            res.locals.userReputation = 0;
        }
    } else {
        res.locals.unreadMessageCount = 0;
        res.locals.pendingClaimCount = 0;
        res.locals.unreadNotificationCount = 0;
        res.locals.userNotifications = [];
        res.locals.userBadge = null;
        res.locals.userReputation = 0;
    }

    next();
});

/* ═══════════════════════════════════════════
   View Engine
   ═══════════════════════════════════════════ */
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(expressLayouts);
app.set('layout', 'layouts/main');

/* ═══════════════════════════════════════════
   Routes
   ═══════════════════════════════════════════ */
const authRoutes = require('./routes/authRoutes');
const itemRoutes = require('./routes/itemRoutes');
const adminRoutes = require('./routes/adminRoutes');
const messageRoutes = require('./routes/messageRoutes');
const claimRoutes = require('./routes/claimRoutes');
const analyticsController = require('./controllers/analyticsController');
const { isAuthenticated } = require('./middleware/authMiddleware');
const { isAdmin } = require('./middleware/adminMiddleware');

app.get('/', (req, res) => {
    res.render('landing', { title: 'Welcome', layout: 'layouts/main' });
});

app.get('/about', (req, res) => {
    res.render('about', { title: 'About Us' });
});

const notificationRoutes = require('./routes/notificationRoutes');

const leaderboardController = require('./controllers/leaderboardController');

app.get('/leaderboard', isAuthenticated, leaderboardController.getLeaderboard);

app.use('/auth', authRoutes);
app.use('/items', itemRoutes);
app.use('/my-reports', (req, res) => res.redirect('/items/my-reports'));
app.use('/admin', adminRoutes);
app.use('/messages', messageRoutes);
app.use('/claims', claimRoutes);
app.use('/notifications', notificationRoutes);

// Analytics route (admin only)
app.get('/admin/analytics', isAuthenticated, isAdmin, analyticsController.getAnalytics);

/* ═══════════════════════════════════════════
   404 Handler
   ═══════════════════════════════════════════ */
app.use((req, res) => {
    res.status(404).render('error', {
        title: 'Page Not Found',
        statusCode: 404,
        message: 'The page you are looking for does not exist.',
    });
});

/* ═══════════════════════════════════════════
   Global Error Handler
   ═══════════════════════════════════════════ */
app.use(errorHandler);

module.exports = app;
