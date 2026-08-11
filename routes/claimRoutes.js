/**
 * Claim Routes
 * All routes require authentication.
 */
const express = require('express');
const router = express.Router();
const claimController = require('../controllers/claimController');
const { isAuthenticated } = require('../middleware/authMiddleware');
const { validateObjectId } = require('../middleware/validateMiddleware');

router.use(isAuthenticated);

/* ── User's claims ── */
router.get('/', claimController.getUserClaims);

/* ── Review claims on your items ── */
router.get('/review', claimController.getReviewClaims);

/* ── Submit a claim ── */
router.get('/:itemId/submit', validateObjectId('itemId'), claimController.getSubmitClaim);
router.post('/:itemId/submit', validateObjectId('itemId'), claimController.postSubmitClaim);

/* ── Accept / Reject ── */
router.post('/:id/accept', validateObjectId('id'), claimController.acceptClaim);
router.post('/:id/reject', validateObjectId('id'), claimController.rejectClaim);

module.exports = router;
