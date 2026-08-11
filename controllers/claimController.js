/**
 * Claim Controller
 * Handles the claim & verify workflow for items.
 */
const Claim = require('../models/Claim');
const Item = require('../models/Item');
const { awardPoints } = require('../utils/reputation');

/* ── GET /claims — User's claims ── */
exports.getUserClaims = async (req, res, next) => {
    try {
        const claims = await Claim.find({ claimant: req.session.user._id })
            .populate('item', 'title type category image status')
            .populate('reviewedBy', 'name')
            .sort({ createdAt: -1 })
            .lean();

        res.render('claims/list', { title: 'My Claims', claims });
    } catch (err) {
        next(err);
    }
};

/* ── GET /claims/:itemId/submit — Show claim form ── */
exports.getSubmitClaim = async (req, res, next) => {
    try {
        const item = await Item.findOne({
            _id: req.params.itemId,
            isDeleted: false,
            status: { $in: ['open', 'claimed'] },
        })
            .populate('createdBy', 'name')
            .lean();

        if (!item) {
            req.flash('error', 'Item not found or no longer available.');
            return res.redirect('/items');
        }

        const { canUserViewItem } = require('../utils/institutionHelper');
        if (!canUserViewItem(req.session.user, item)) {
            req.flash('error', '🔒 Access Denied: You cannot claim an item outside your campus domain network.');
            return res.redirect('/items');
        }

        // Can't claim your own item
        if (item.createdBy._id.toString() === req.session.user._id.toString()) {
            req.flash('error', 'You cannot claim your own item.');
            return res.redirect(`/items/${item._id}`);
        }

        // Check for existing pending claim
        const existingClaim = await Claim.findOne({
            item: item._id,
            claimant: req.session.user._id,
            status: 'pending',
        });

        if (existingClaim) {
            req.flash('error', 'You already have a pending claim on this item.');
            return res.redirect('/claims');
        }

        res.render('claims/submit', { title: 'Claim Item', item });
    } catch (err) {
        next(err);
    }
};

/* ── POST /claims/:itemId — Submit a claim ── */
exports.postSubmitClaim = async (req, res, next) => {
    try {
        const { verificationAnswer, message } = req.body;
        const item = await Item.findOne({
            _id: req.params.itemId,
            isDeleted: false,
            status: { $in: ['open', 'claimed'] },
        });

        if (!item) {
            req.flash('error', 'Item not found.');
            return res.redirect('/items');
        }

        if (item.createdBy.toString() === req.session.user._id.toString()) {
            req.flash('error', 'You cannot claim your own item.');
            return res.redirect(`/items/${item._id}`);
        }

        await Claim.create({
            claimant: req.session.user._id,
            item: item._id,
            verificationAnswer: verificationAnswer || '',
            message: message || '',
        });

        // Update item status to "claimed"
        if (item.status === 'open') {
            item.status = 'claimed';
            await item.save();
        }

        // Send in-app notification to item owner
        const { createNotification } = require('../utils/notification');
        await createNotification(
            item.createdBy,
            'CLAIM_RECEIVED',
            '✋ New Claim Received',
            `Someone submitted a claim for your "${item.title}".`,
            '/claims/review'
        );

        req.flash('success', 'Claim submitted! The item owner will review it.');
        res.redirect('/claims');
    } catch (err) {
        next(err);
    }
};

/* ── GET /claims/review — View claims on your items ── */
exports.getReviewClaims = async (req, res, next) => {
    try {
        // Get all items owned by current user
        const myItems = await Item.find({
            createdBy: req.session.user._id,
            isDeleted: false,
        }).select('_id');

        const itemIds = myItems.map((i) => i._id);

        const claims = await Claim.find({ item: { $in: itemIds } })
            .populate('claimant', 'name email reputationPoints')
            .populate('item', 'title type category image status verificationQuestion')
            .sort({ createdAt: -1 })
            .lean();

        res.render('claims/review', { title: 'Review Claims', claims });
    } catch (err) {
        next(err);
    }
};

/* ── POST /claims/:id/accept — Accept a claim ── */
exports.acceptClaim = async (req, res, next) => {
    try {
        const claim = await Claim.findById(req.params.id).populate('item');
        if (!claim || claim.status !== 'pending') {
            req.flash('error', 'Claim not found or already reviewed.');
            return res.redirect('/claims/review');
        }

        // Verify ownership
        if (claim.item.createdBy.toString() !== req.session.user._id.toString()) {
            req.flash('error', 'You can only review claims on your own items.');
            return res.redirect('/claims/review');
        }

        claim.status = 'accepted';
        claim.reviewedBy = req.session.user._id;
        claim.reviewedAt = new Date();
        claim.reviewNote = req.body.reviewNote || '';
        await claim.save();

        // Mark item as resolved
        claim.item.status = 'resolved';
        await claim.item.save();

        // Reject all other pending claims on this item
        await Claim.updateMany(
            { item: claim.item._id, status: 'pending', _id: { $ne: claim._id } },
            { status: 'rejected', reviewedBy: req.session.user._id, reviewedAt: new Date(), reviewNote: 'Another claim was accepted.' }
        );

        // Award reputation points
        await awardPoints(claim.claimant.toString(), 'SUCCESSFUL_RETURN');
        await awardPoints(req.session.user._id, 'SUCCESSFUL_RETURN');

        // Send in-app notification to claimant
        const { createNotification } = require('../utils/notification');
        await createNotification(
            claim.claimant,
            'CLAIM_UPDATED',
            '🎉 Claim Accepted!',
            `Your claim for "${claim.item.title}" was accepted by the owner!`,
            '/claims'
        );

        req.flash('success', 'Claim accepted! Item marked as resolved. 🎉');
        res.redirect('/claims/review');
    } catch (err) {
        next(err);
    }
};

/* ── POST /claims/:id/reject — Reject a claim ── */
exports.rejectClaim = async (req, res, next) => {
    try {
        const claim = await Claim.findById(req.params.id).populate('item');
        if (!claim || claim.status !== 'pending') {
            req.flash('error', 'Claim not found or already reviewed.');
            return res.redirect('/claims/review');
        }

        if (claim.item.createdBy.toString() !== req.session.user._id.toString()) {
            req.flash('error', 'You can only review claims on your own items.');
            return res.redirect('/claims/review');
        }

        claim.status = 'rejected';
        claim.reviewedBy = req.session.user._id;
        claim.reviewedAt = new Date();
        claim.reviewNote = req.body.reviewNote || '';
        await claim.save();

        // Check if any pending claims remain
        const pendingCount = await Claim.countDocuments({ item: claim.item._id, status: 'pending' });
        if (pendingCount === 0 && claim.item.status === 'claimed') {
            claim.item.status = 'open';
            await claim.item.save();
        }

        // Deduct reputation points
        await awardPoints(claim.claimant.toString(), 'CLAIM_REJECTED');

        req.flash('success', 'Claim rejected.');
        res.redirect('/claims/review');
    } catch (err) {
        next(err);
    }
};
