/**
 * Message Controller
 * Handles inbox, conversation threads, and sending messages.
 */
const Message = require('../models/Message');
const Item = require('../models/Item');
const User = require('../models/User');

/* ── GET /messages  — Inbox: list all conversations ── */
exports.getInbox = async (req, res, next) => {
    try {
        const userId = req.session.user._id;

        // Get all messages where user is sender or receiver
        const messages = await Message.find({
            $or: [{ sender: userId }, { receiver: userId }],
        })
            .populate('sender', 'name')
            .populate('receiver', 'name')
            .populate('item', 'title type category')
            .sort({ createdAt: -1 })
            .lean();

        // Group messages into conversations (by item + other user)
        const conversationMap = new Map();

        messages.forEach((msg) => {
            const otherUser =
                msg.sender._id.toString() === userId.toString()
                    ? msg.receiver
                    : msg.sender;
            const key = `${msg.item._id}_${otherUser._id}`;

            if (!conversationMap.has(key)) {
                conversationMap.set(key, {
                    item: msg.item,
                    otherUser,
                    lastMessage: msg,
                    unreadCount: 0,
                });
            }

            // Count unread messages (only those sent TO the current user)
            if (
                msg.receiver._id.toString() === userId.toString() &&
                !msg.isRead
            ) {
                const conv = conversationMap.get(key);
                conv.unreadCount++;
            }
        });

        const conversations = Array.from(conversationMap.values());

        res.render('messages/inbox', {
            title: 'Messages',
            conversations,
        });
    } catch (err) {
        next(err);
    }
};

/* ── GET /messages/:itemId/:userId  — Conversation thread ── */
exports.getConversation = async (req, res, next) => {
    try {
        const currentUserId = req.session.user._id;
        const { itemId, userId } = req.params;

        // Verify the item exists
        const item = await Item.findById(itemId)
            .populate('createdBy', 'name email')
            .lean();
        if (!item) {
            req.flash('error', 'Item not found.');
            return res.redirect('/messages');
        }

        // Verify the other user exists
        const otherUser = await User.findById(userId).select('name email').lean();
        if (!otherUser) {
            req.flash('error', 'User not found.');
            return res.redirect('/messages');
        }

        // Get all messages in this conversation
        const messages = await Message.find({
            item: itemId,
            $or: [
                { sender: currentUserId, receiver: userId },
                { sender: userId, receiver: currentUserId },
            ],
        })
            .populate('sender', 'name')
            .sort({ createdAt: 1 })
            .lean();

        // Mark unread messages as read
        await Message.updateMany(
            {
                item: itemId,
                sender: userId,
                receiver: currentUserId,
                isRead: false,
            },
            { isRead: true }
        );

        res.render('messages/conversation', {
            title: `Chat with ${otherUser.name}`,
            messages,
            item,
            otherUser,
        });
    } catch (err) {
        next(err);
    }
};

/* ── POST /messages/:itemId/:userId  — Send a message ── */
exports.sendMessage = async (req, res, next) => {
    try {
        const currentUserId = req.session.user._id;
        const { itemId, userId } = req.params;
        const { content } = req.body;

        if (!content || !content.trim()) {
            req.flash('error', 'Message cannot be empty.');
            return res.redirect(`/messages/${itemId}/${userId}`);
        }

        // Prevent sending to yourself
        if (currentUserId.toString() === userId.toString()) {
            req.flash('error', 'You cannot message yourself.');
            return res.redirect(`/messages/${itemId}/${userId}`);
        }

        await Message.create({
            sender: currentUserId,
            receiver: userId,
            item: itemId,
            content: content.trim(),
        });

        res.redirect(`/messages/${itemId}/${userId}`);
    } catch (err) {
        next(err);
    }
};
