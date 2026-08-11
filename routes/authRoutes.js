/**
 * Auth Routes
 * Registration, login, and logout with rate limiting and validation.
 */
const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const { isAuthenticated, isGuest } = require('../middleware/authMiddleware');
const {
    registerRules,
    loginRules,
    handleValidationErrors,
} = require('../middleware/validateMiddleware');

/* ── Rate limiter for login (prevent brute force) ── */
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === 'production' ? 10 : 1000,
    skip: (req) => process.env.NODE_ENV !== 'production',
    message: 'Too many login attempts. Please try again after 15 minutes.',
    standardHeaders: true,
    legacyHeaders: false,
});

/* ── Registration ── */
router.get('/register', isGuest, authController.getRegister);
router.post(
    '/register',
    isGuest,
    registerRules,
    handleValidationErrors('/auth/register'),
    authController.postRegister
);

/* ── Login ── */
router.get('/login', isGuest, authController.getLogin);
router.post(
    '/login',
    isGuest,
    loginLimiter,
    loginRules,
    handleValidationErrors('/auth/login'),
    authController.postLogin
);

/* ── Profile ── */
router.get('/profile', isAuthenticated, authController.getProfile);

/* ── Logout ── */
router.get('/logout', isAuthenticated, authController.getLogout);

module.exports = router;
