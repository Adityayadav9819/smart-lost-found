/**
 * XSS Sanitization Middleware
 * Recursively sanitizes req.body, req.query, and req.params using the `xss` library
 * to prevent Cross-Site Scripting attacks.
 */
const xss = require('xss');

/**
 * Recursively clean an object or string
 * @param {*} data
 * @returns {*} sanitized data
 */
const clean = (data) => {
    if (typeof data === 'string') {
        return xss(data);
    }
    if (Array.isArray(data)) {
        return data.map((item) => clean(item));
    }
    if (typeof data === 'object' && data !== null) {
        const cleanedObj = {};
        for (const [key, value] of Object.entries(data)) {
            cleanedObj[key] = clean(value);
        }
        return cleanedObj;
    }
    return data;
};

const xssSanitizer = () => {
    return (req, res, next) => {
        if (req.body) req.body = clean(req.body);
        if (req.query) req.query = clean(req.query);
        if (req.params) req.params = clean(req.params);
        next();
    };
};

module.exports = xssSanitizer;
