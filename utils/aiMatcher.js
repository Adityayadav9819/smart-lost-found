/**
 * AI Matcher — TF-IDF + Cosine Similarity
 *
 * Compares newly created items against opposite-type open items
 * to find potential lost↔found matches.
 *
 * Optimized with category pre-filtering to avoid O(n²) explosion.
 */
const Item = require('../models/Item');
const User = require('../models/User');
const { sendMatchEmail } = require('../config/mailer');

/* ── Stop words (common English words to ignore) ── */
const STOP_WORDS = new Set([
    'a', 'an', 'the', 'is', 'it', 'in', 'on', 'at', 'to', 'of', 'for',
    'and', 'or', 'but', 'not', 'with', 'this', 'that', 'was', 'are',
    'be', 'has', 'had', 'have', 'from', 'by', 'as', 'do', 'did', 'does',
    'will', 'would', 'could', 'should', 'may', 'might', 'can', 'been',
    'being', 'if', 'then', 'than', 'so', 'no', 'yes', 'up', 'out',
    'my', 'your', 'his', 'her', 'its', 'our', 'their', 'i', 'me', 'we',
    'you', 'he', 'she', 'they', 'them', 'what', 'which', 'who', 'when',
    'where', 'how', 'all', 'each', 'every', 'both', 'few', 'more',
    'most', 'other', 'some', 'such', 'only', 'own', 'same', 'very',
    'just', 'because', 'about', 'into', 'through', 'during', 'before',
    'after', 'above', 'below', 'between', 'under', 'over', 'again',
    'further', 'once', 'here', 'there', 'any', 'also', 'too',
]);

/**
 * Preprocess text: lowercase, remove punctuation, tokenize, remove stop words.
 * Simple stemming via suffix removal.
 * @param {string} text
 * @returns {string[]} Array of cleaned tokens
 */
function preprocessText(text) {
    if (!text) return [];

    const tokens = text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')   // remove punctuation
        .split(/\s+/)                     // tokenize
        .filter((t) => t.length > 1 && !STOP_WORDS.has(t));

    // Simple suffix stemming
    return tokens.map((token) => {
        if (token.endsWith('ing') && token.length > 5) return token.slice(0, -3);
        if (token.endsWith('tion') && token.length > 5) return token.slice(0, -4);
        if (token.endsWith('ness') && token.length > 5) return token.slice(0, -4);
        if (token.endsWith('ment') && token.length > 5) return token.slice(0, -4);
        if (token.endsWith('able') && token.length > 5) return token.slice(0, -4);
        if (token.endsWith('ly') && token.length > 4) return token.slice(0, -2);
        if (token.endsWith('ed') && token.length > 4) return token.slice(0, -2);
        if (token.endsWith('es') && token.length > 4) return token.slice(0, -2);
        if (token.endsWith('s') && token.length > 3) return token.slice(0, -1);
        return token;
    });
}

/**
 * Build TF-IDF vectors for a set of documents.
 * @param {string[][]} documents - Array of tokenized documents
 * @returns {{ vectors: Map<string,number>[], idf: Map<string,number> }}
 */
function calculateTFIDF(documents) {
    const n = documents.length;
    const df = new Map(); // document frequency

    // Count document frequency for each term
    documents.forEach((doc) => {
        const seen = new Set(doc);
        seen.forEach((term) => {
            df.set(term, (df.get(term) || 0) + 1);
        });
    });

    // Compute IDF
    const idf = new Map();
    df.forEach((freq, term) => {
        idf.set(term, Math.log((n + 1) / (freq + 1)) + 1); // smoothed IDF
    });

    // Compute TF-IDF vectors
    const vectors = documents.map((doc) => {
        const tf = new Map();
        doc.forEach((term) => {
            tf.set(term, (tf.get(term) || 0) + 1);
        });

        const vec = new Map();
        tf.forEach((count, term) => {
            const tfVal = count / doc.length;
            vec.set(term, tfVal * (idf.get(term) || 0));
        });
        return vec;
    });

    return { vectors, idf };
}

/**
 * Compute cosine similarity between two TF-IDF vectors.
 * @param {Map<string,number>} vecA
 * @param {Map<string,number>} vecB
 * @returns {number} Similarity score between 0 and 1
 */
function cosineSimilarity(vecA, vecB) {
    let dot = 0;
    let magA = 0;
    let magB = 0;

    vecA.forEach((val, key) => {
        magA += val * val;
        if (vecB.has(key)) {
            dot += val * vecB.get(key);
        }
    });

    vecB.forEach((val) => {
        magB += val * val;
    });

    magA = Math.sqrt(magA);
    magB = Math.sqrt(magB);

    if (magA === 0 || magB === 0) return 0;

    return dot / (magA * magB);
}

/**
 * Find potential matches for a newly created item.
 *
 * Strategy:
 * 1. Fetch opposite-type open items (lost↔found) filtered by same category
 * 2. Build TF-IDF over new item + candidates
 * 3. Compute cosine similarity
 * 4. Store matches above threshold in both items
 * 5. Send email notifications
 *
 * @param {Object} newItem - Mongoose document of the newly created item
 * @returns {Object[]} Array of match objects { itemId, score }
 */
async function findMatches(newItem) {
    const threshold = parseFloat(process.env.MATCH_THRESHOLD) || 0.3;
    const oppositeType = newItem.type === 'lost' ? 'found' : 'lost';

    // Step 1: Pre-filter by category + opposite type + open status
    const candidates = await Item.find({
        type: oppositeType,
        category: newItem.category,
        status: 'open',
        isDeleted: false,
        _id: { $ne: newItem._id },
    }).populate('createdBy', 'name email');

    if (candidates.length === 0) return [];

    // Step 2: Build documents (newItem is index 0)
    const newItemText = `${newItem.title} ${newItem.description} ${newItem.category}`;
    const documents = [preprocessText(newItemText)];

    candidates.forEach((candidate) => {
        const text = `${candidate.title} ${candidate.description} ${candidate.category}`;
        documents.push(preprocessText(text));
    });

    // Step 3: Compute TF-IDF
    const { vectors } = calculateTFIDF(documents);
    const newItemVector = vectors[0];

    // Step 4: Calculate cosine similarity with each candidate
    const matches = [];

    for (let i = 0; i < candidates.length; i++) {
        const score = cosineSimilarity(newItemVector, vectors[i + 1]);

        if (score >= threshold) {
            matches.push({
                itemId: candidates[i]._id,
                score: Math.round(score * 10000) / 10000, // 4 decimal places
            });

            // Also add the reverse match to the candidate
            await Item.findByIdAndUpdate(candidates[i]._id, {
                $push: {
                    matches: {
                        itemId: newItem._id,
                        score: Math.round(score * 10000) / 10000,
                    },
                },
            });

            // Create in-app notifications
            try {
                const { createNotification } = require('./notification');
                const percent = Math.round(score * 100);
                createNotification(
                    newItem.createdBy,
                    'AI_MATCH',
                    '🤖 AI Match Alert!',
                    `Found a ${percent}% match for your "${newItem.title}"!`,
                    `/items/${newItem._id}/matches`
                );
                const candUserId = candidates[i].createdBy._id || candidates[i].createdBy;
                if (candUserId) {
                    createNotification(
                        candUserId,
                        'AI_MATCH',
                        '🤖 AI Match Alert!',
                        `Found a ${percent}% match for your "${candidates[i].title}"!`,
                        `/items/${candidates[i]._id}/matches`
                    );
                }
            } catch (notifErr) {
                console.error('In-app notification error:', notifErr.message);
            }

            // Step 5: Send email notifications (non-blocking)
            try {
                const newItemOwner = await User.findById(newItem.createdBy);
                const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

                // Email to new item owner
                if (newItemOwner && newItemOwner.email) {
                    sendMatchEmail(newItemOwner.email, '🔍 Potential Match Found!', {
                        userName: newItemOwner.name,
                        itemTitle: newItem.title,
                        matchTitle: candidates[i].title,
                        matchScore: score,
                        itemImage: newItem.image ? `/uploads/${newItem.image}` : null,
                        matchImage: candidates[i].image ? `/uploads/${candidates[i].image}` : null,
                        loginUrl: `${baseUrl}/auth/login`,
                    });
                }

                // Email to candidate item owner
                if (candidates[i].createdBy && candidates[i].createdBy.email) {
                    sendMatchEmail(candidates[i].createdBy.email, '🔍 Potential Match Found!', {
                        userName: candidates[i].createdBy.name,
                        itemTitle: candidates[i].title,
                        matchTitle: newItem.title,
                        matchScore: score,
                        itemImage: candidates[i].image ? `/uploads/${candidates[i].image}` : null,
                        matchImage: newItem.image ? `/uploads/${newItem.image}` : null,
                        loginUrl: `${baseUrl}/auth/login`,
                    });
                }
            } catch (emailErr) {
                console.error('Email notification error:', emailErr.message);
            }
        }
    }

    // Update new item's matches array
    if (matches.length > 0) {
        await Item.findByIdAndUpdate(newItem._id, {
            $push: { matches: { $each: matches } },
        });
    }

    return matches;
}

module.exports = {
    preprocessText,
    calculateTFIDF,
    cosineSimilarity,
    findMatches,
};
