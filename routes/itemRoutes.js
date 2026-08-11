/**
 * Item Routes
 * CRUD for lost/found items with upload, validation, and auth protection.
 */
const express = require('express');
const router = express.Router();
const itemController = require('../controllers/itemController');
const { isAuthenticated } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');
const {
    itemRules,
    searchRules,
    validateObjectId,
    handleValidationErrors,
} = require('../middleware/validateMiddleware');

/* ── All item routes require authentication ── */
router.use(isAuthenticated);

/* ── List items (with search/filter/pagination) ── */
router.get('/', searchRules, itemController.listItems);

/* ── Create item form ── */
router.get('/create', itemController.getCreateItem);

/* ── Submit new item ── */
router.post(
    '/',
    upload.single('image'),
    itemRules,
    handleValidationErrors('/items/create'),
    itemController.postCreateItem
);

/* ── Map view ── */
router.get('/map', async (req, res, next) => {
    try {
        const Item = require('../models/Item');
        const isAdmin = req.session && req.session.user && req.session.user.role === 'admin';
        const filter = { isDeleted: false };
        if (!isAdmin) {
            filter.status = { $ne: 'resolved' };
        }

        const items = await Item.find(filter)
            .select('title type category status location _id')
            .lean();
        res.render('items/map', { title: 'Items Map', items });
    } catch (err) {
        next(err);
    }
});

/* ── My reports ── */
router.get('/my-reports', itemController.getMyReports);

/* ── Item detail ── */
router.get('/:id', validateObjectId('id'), itemController.getItemDetail);

/* ── Item matches (AI) ── */
router.get('/:id/matches', validateObjectId('id'), itemController.getItemMatches);

/* ── Campus Poster PDF ── */
router.get('/:id/poster-pdf', validateObjectId('id'), itemController.generateCampusPosterPDF);

/* ── Soft delete item (owner only) ── */
router.post('/:id/delete', validateObjectId('id'), itemController.deleteItem);

module.exports = router;
