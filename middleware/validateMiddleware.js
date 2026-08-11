/**
 * Validation Middleware
 * Express-validator rule sets and a result handler for forms and ObjectIds.
 */
const { body, param, query, validationResult } = require('express-validator');
const mongoose = require('mongoose');

/* ── Helper: handle validation results ── */
const handleValidationErrors = (redirectPath) => (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        const messages = errors.array().map((e) => e.msg);
        req.flash('error', messages.join(' | '));
        return res.redirect(redirectPath || 'back');
    }
    next();
};

/* ── Helper: validate MongoDB ObjectId in params ── */
const validateObjectId = (paramName = 'id') => (req, res, next) => {
    if (!mongoose.Types.ObjectId.isValid(req.params[paramName])) {
        req.flash('error', 'Invalid resource ID.');
        return res.redirect('back');
    }
    next();
};

/* ── Registration rules ── */
const registerRules = [
    body('name')
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage('Name must be 2–100 characters.')
        .escape(),
    body('email')
        .trim()
        .isEmail()
        .withMessage('Please enter a valid email address.')
        .normalizeEmail(),
    body('password')
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters.'),
    body('confirmPassword').custom((value, { req }) => {
        if (value !== req.body.password) {
            throw new Error('Passwords do not match.');
        }
        return true;
    }),
];

/* ── Login rules ── */
const loginRules = [
    body('email')
        .trim()
        .isEmail()
        .withMessage('Please enter a valid email address.')
        .normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required.'),
];

/* ── Item creation rules ── */
const itemRules = [
    body('title')
        .trim()
        .isLength({ min: 3, max: 150 })
        .withMessage('Title must be 3–150 characters.')
        .escape(),
    body('description')
        .trim()
        .isLength({ min: 10, max: 2000 })
        .withMessage('Description must be 10–2000 characters.'),
    body('category')
        .isIn([
            'electronics', 'clothing', 'documents', 'keys',
            'bags', 'accessories', 'books', 'sports', 'pets', 'other',
        ])
        .withMessage('Invalid category.'),
    body('type')
        .isIn(['lost', 'found'])
        .withMessage('Type must be lost or found.'),
];

/* ── Search / filter query rules ── */
const searchRules = [
    query('keyword').optional().trim().escape(),
    query('type').optional().isIn(['', 'lost', 'found']).withMessage('Invalid type filter.'),
    query('category')
        .optional()
        .isIn([
            '', 'electronics', 'clothing', 'documents', 'keys',
            'bags', 'accessories', 'books', 'sports', 'pets', 'other',
        ])
        .withMessage('Invalid category filter.'),
    query('status').optional().isIn(['', 'open', 'closed']).withMessage('Invalid status filter.'),
    query('dateFrom').optional().isISO8601().withMessage('Invalid start date.'),
    query('dateTo').optional().isISO8601().withMessage('Invalid end date.'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer.'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be 1–100.'),
];

module.exports = {
    handleValidationErrors,
    validateObjectId,
    registerRules,
    loginRules,
    itemRules,
    searchRules,
};
