import express from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import db from './database';
import { createJob, getJob } from './gemini';
import { calculateNextReview } from './srs';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Helper to get ESID from cookie
function getUserId(req: express.Request): bigint | null {
    const cookieId = req.cookies.userId;
    if (!cookieId) return null;

    // Check sessions table first
    const session = db.prepare('SELECT user_id FROM sessions WHERE cookie_id = ?').get(cookieId) as { user_id: bigint } | undefined;
    if (session) return session.user_id;

    // Fallback to legacy users table (should be migrated, but just in case)
    const user = db.prepare('SELECT id FROM users WHERE cookie_id = ?').get(cookieId) as { id: bigint } | undefined;
    return user ? user.id : null;
}

// Auth Init
router.post('/auth/init', (req, res) => {
    let cookieId = req.cookies.userId;
    let userId: bigint | null = null;

    if (cookieId) {
        // Check session
        const session = db.prepare('SELECT user_id FROM sessions WHERE cookie_id = ?').get(cookieId) as { user_id: bigint } | undefined;
        if (session) {
            userId = session.user_id;
        } else {
            // Check legacy
            const user = db.prepare('SELECT id FROM users WHERE cookie_id = ?').get(cookieId) as { id: bigint } | undefined;
            if (user) {
                userId = user.id;
                // Migrate to session if missing (lazy migration)
                db.prepare('INSERT OR IGNORE INTO sessions (cookie_id, user_id) VALUES (?, ?)').run(cookieId, userId);
            }
        }
    }

    if (!userId) {
        // Create new user
        userId = db.prepare('SELECT esid()').pluck().get() as bigint;
        cookieId = uuidv4();

        const transaction = db.transaction(() => {
            db.prepare('INSERT INTO users (id) VALUES (?)').run(userId);
            db.prepare('INSERT INTO sessions (cookie_id, user_id) VALUES (?, ?)').run(cookieId, userId);
        });
        transaction();

        res.cookie('userId', cookieId, { httpOnly: true, maxAge: 365 * 24 * 60 * 60 * 1000 });
    }

    // Return the ESID (as string due to JSON serialization patch)
    res.json({ userId });
});

// Generate Auth Token (for QR)
router.get('/auth/token', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const token = uuidv4();
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes

    db.prepare('INSERT INTO auth_tokens (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);

    res.json({ token, expiresAt });
});

// Connect Device (Consume Token)
router.post('/auth/connect', (req, res) => {
    const { token } = req.body;
    if (!token) {
        return res.status(400).json({ error: 'Token required' });
    }

    const row = db.prepare('SELECT user_id, expires_at FROM auth_tokens WHERE token = ?').get(token) as any;

    if (!row) {
        return res.status(404).json({ error: 'Invalid token' });
    }

    if (row.expires_at < Date.now()) {
        db.prepare('DELETE FROM auth_tokens WHERE token = ?').run(token);
        return res.status(400).json({ error: 'Token expired' });
    }

    // Create new session for this device
    const cookieId = uuidv4();
    db.prepare('INSERT INTO sessions (cookie_id, user_id) VALUES (?, ?)').run(cookieId, row.user_id);

    // Set cookie
    res.cookie('userId', cookieId, { httpOnly: true, maxAge: 365 * 24 * 60 * 60 * 1000 });

    // Delete used token
    db.prepare('DELETE FROM auth_tokens WHERE token = ?').run(token);

    res.json({ success: true, userId: row.user_id.toString() });
});

// Upload
router.post('/upload', upload.single('file'), (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }

    const content = req.file.buffer.toString('utf-8');
    // Simple regex to match Chinese characters
    const chars = Array.from(new Set(content.match(/[\u4e00-\u9fa5]/g) || []));

    if (chars.length === 0) {
        return res.status(400).json({ error: 'No Chinese characters found' });
    }

    // Create job
    const jobId = createJob(chars);
    res.json({ jobId, count: chars.length });
});

// Job Progress
router.get('/upload/progress/:jobId', (req, res) => {
    const job = getJob(req.params.jobId);
    if (!job) {
        return res.status(404).json({ error: 'Job not found' });
    }
    res.json(job);
});

// Get Review Items
router.get('/review', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    // Fetch up to 20 of each to allow filling the session if one side is empty
    const readItems = db.prepare(`
        SELECT c.*, up.srs_stage, up.last_reviewed, up.type
        FROM user_progress up
        JOIN characters c ON up.char_id = c.char
        WHERE up.user_id = ? AND up.type = 'read' AND (up.next_review < ? OR up.next_review IS NULL)
        ORDER BY up.next_review ASC
        LIMIT 20
    `).all(userId, Date.now()) as any[];

    const writeItems = db.prepare(`
        SELECT c.*, up.srs_stage, up.last_reviewed, up.type
        FROM user_progress up
        JOIN characters c ON up.char_id = c.char
        WHERE up.user_id = ? AND up.type = 'write' AND (up.next_review < ? OR up.next_review IS NULL)
        ORDER BY up.next_review ASC
        LIMIT 20
    `).all(userId, Date.now()) as any[];

    // Interleave items to maintain balance, up to 20 total
    const dueItems = [];
    let r = 0, w = 0;
    while (dueItems.length < 20 && (r < readItems.length || w < writeItems.length)) {
        if (r < readItems.length) dueItems.push(readItems[r++]);
        if (dueItems.length < 20 && w < writeItems.length) dueItems.push(writeItems[w++]);
    }

    // Shuffle the final selection for variety
    const shuffled = dueItems.sort(() => Math.random() - 0.5);

    res.json(shuffled);
});

import { schedule, Grade, FSRSItem, interval } from './fsrs';

// ...

// Submit Review
router.post('/review', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { char, grade, type } = req.body; // type: 'read' | 'write'

    if (!char || grade === undefined || !type) {
        return res.status(400).json({ error: 'Missing char, grade, or type' });
    }

    const row = db.prepare('SELECT * FROM user_progress WHERE user_id = ? AND char_id = ? AND type = ?').get(userId, char, type) as any;

    let item: FSRSItem | null = null;
    if (row && row.stability !== null && row.difficulty !== null) {
        item = {
            stability: row.stability,
            difficulty: row.difficulty,
            last_reviewed: row.last_reviewed
        };
    }

    // Map frontend grade to FSRS Grade
    // Frontend: 1 (Hard/Forgot), 3 (Good), 5 (Easy)
    let fsrsGrade: Grade;
    if (grade <= 1) fsrsGrade = Grade.Forgot;
    else if (grade <= 3) fsrsGrade = Grade.Good;
    else fsrsGrade = Grade.Easy;

    const result = schedule(item, fsrsGrade);

    // Update Progress
    const update = db.prepare(`
        INSERT INTO user_progress (user_id, char_id, type, srs_stage, next_review, last_reviewed, stability, difficulty)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, char_id, type) DO UPDATE SET
        srs_stage = excluded.srs_stage,
        next_review = excluded.next_review,
        last_reviewed = excluded.last_reviewed,
        stability = excluded.stability,
        difficulty = excluded.difficulty
    `);

    // We map stability to a "stage" roughly for backward compat or UI display if needed, 
    // but really srs_stage is less relevant now. We can just increment it or use it as a counter.
    // Let's just keep it as is or increment it.
    const currentStage = row ? Number(row.srs_stage) : 0;
    const newStage = currentStage + 1;

    update.run(userId, char, type, newStage, result.next_review, Date.now(), result.stability, result.difficulty);

    // Log History
    const history = db.prepare(`
        INSERT INTO review_history (id, user_id, char_id, type, grade, srs_stage_before, srs_stage_after, stability, difficulty)
        VALUES (esid(), ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    history.run(userId, char, type, grade, currentStage, newStage, result.stability, result.difficulty);

    res.json({ success: true, nextReview: result.next_review });
});

// Stroke Data Proxy/Cache
router.get('/strokes/:char', async (req, res) => {
    const { char } = req.params;

    // Check DB
    const row = db.prepare('SELECT strokes_data FROM characters WHERE char = ?').get(char) as any;
    if (row && row.strokes_data) {
        return res.json(JSON.parse(row.strokes_data));
    }

    // Fetch from CDN
    try {
        const response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${char}.json`);
        if (!response.ok) throw new Error('Failed to fetch');
        const data = await response.json();

        // If character didn't exist (e.g. requested directly), we might want to insert it? 
        // For now, assume it exists or we just return data. 
        // Actually, if it doesn't exist in DB, the UPDATE will do nothing.
        // Let's insert if missing to be safe, though usually we upload first.
        const insert = db.prepare('INSERT OR IGNORE INTO characters (char, strokes_data) VALUES (?, ?)');
        insert.run(char, JSON.stringify(data));

        res.json(data);
    } catch (error) {
        console.error('Error fetching strokes:', error);
        res.status(500).json({ error: 'Failed to fetch strokes' });
    }
});

// Load All Cached Characters
router.post('/library/load-all', (req, res) => {
    const userId = req.cookies.userId;
    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const allChars = db.prepare('SELECT char FROM characters').all() as { char: string }[];

    const insert = db.prepare(`
        INSERT OR IGNORE INTO user_progress (user_id, char_id, type, srs_stage, next_review, last_reviewed)
        VALUES (?, ?, ?, 0, ?, ?)
    `);

    const now = Date.now();
    let added = 0;

    const insertMany = db.transaction((chars: { char: string }[]) => {
        for (const c of chars) {
            // Insert Read track
            let result = insert.run(userId, c.char, 'read', now, now);
            if (result.changes > 0) added++;

            // Insert Write track
            result = insert.run(userId, c.char, 'write', now, now);
            if (result.changes > 0) added++;
        }
    });

    insertMany(allChars);

    res.json({ added, total: allChars.length });
});

// --- Word List Management ---

// Get Current User Info
router.get('/auth/me', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.json({ user: null });
    }
    const user = db.prepare('SELECT id, is_admin FROM users WHERE id = ?').get(userId) as any;
    res.json({ user: { id: user.id.toString(), isAdmin: !!(user && Number(user.is_admin) === 1) } });
});

// Get All Lists (Public + Owned)
router.get('/lists', (req, res) => {
    const userId = getUserId(req);

    let lists;
    if (userId) {
        lists = db.prepare(`
            SELECT * FROM word_lists 
            WHERE is_public = 1 OR owner_id = ? 
            ORDER BY name ASC
        `).all(userId);
    } else {
        lists = db.prepare('SELECT * FROM word_lists WHERE is_public = 1 ORDER BY name ASC').all();
    }

    // Get counts
    const counts = db.prepare('SELECT list_id, COUNT(*) as count FROM word_list_items GROUP BY list_id').all() as any[];
    const countMap = new Map(counts.map(c => [c.list_id, c.count]));

    const result = lists.map((l: any) => ({
        ...l,
        id: l.id.toString(), // Ensure string for BigInt
        owner_id: l.owner_id ? l.owner_id.toString() : null,
        count: countMap.get(l.id) || 0,
        isPublic: !!l.is_public
    }));

    res.json(result);
});



// Create/Import List
router.post('/lists', upload.single('file'), (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { name, description, text, isPublic } = req.body;
    let content = text || '';

    if (req.file) {
        content = req.file.buffer.toString('utf-8');
    }

    if (!name) {
        return res.status(400).json({ error: 'List name is required' });
    }

    // Check admin status for public lists
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(userId) as any;
    const isAdmin = user && Number(user.is_admin) === 1;
    const makePublic = isPublic === 'true' && isAdmin ? 1 : 0;

    const chars = Array.from(new Set(content.match(/[\u4e00-\u9fa5]/g) || [])) as string[];

    if (chars.length === 0) {
        return res.status(400).json({ error: 'No Chinese characters found in content' });
    }

    const insertList = db.prepare('INSERT INTO word_lists (id, name, description, owner_id, is_public) VALUES (?, ?, ?, ?, ?)');
    const insertItem = db.prepare('INSERT OR IGNORE INTO word_list_items (list_id, char_id) VALUES (?, ?)');
    const insertChar = db.prepare('INSERT OR IGNORE INTO characters (char) VALUES (?)');

    const createTransaction = db.transaction(() => {
        const listId = db.prepare('SELECT esid()').pluck().get();
        console.log('SQL:', insertList.source);
        console.log('Params:', { listId, name, description, userId, makePublic });
        insertList.run(listId, name, description || '', userId, makePublic);

        for (const char of chars) {
            insertChar.run(char);
            insertItem.run(listId, char);
        }
        return listId;
    });

    try {
        const listId = createTransaction() as bigint;

        // Trigger background processing for new characters
        const jobId = createJob(chars);

        res.json({ success: true, listId: listId.toString(), count: chars.length, jobId });
    } catch (error) {
        console.error('Failed to create list:', error);
        res.status(500).json({ error: 'Failed to create list' });
    }
});

// Load List to User Library (Set Union)
router.post('/lists/:id/load', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;

    // Check permissions
    const list = db.prepare('SELECT owner_id, is_public FROM word_lists WHERE id = ?').get(id) as any;
    if (!list) {
        return res.status(404).json({ error: 'List not found' });
    }

    if (!list.is_public && list.owner_id !== userId) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    const items = db.prepare('SELECT char_id FROM word_list_items WHERE list_id = ?').all(id) as { char_id: string }[];

    if (items.length === 0) {
        return res.status(404).json({ error: 'List is empty' });
    }

    const insert = db.prepare(`
        INSERT OR IGNORE INTO user_progress (user_id, char_id, type, srs_stage, next_review, last_reviewed, stability, difficulty)
        VALUES (?, ?, ?, 0, ?, NULL, ?, ?)
    `);

    // Prepare statement to find latest history for a char/type
    const findHistory = db.prepare(`
        SELECT stability, difficulty, reviewed_at 
        FROM review_history 
        WHERE user_id = ? AND char_id = ? AND type = ? 
        ORDER BY reviewed_at DESC 
        LIMIT 1
    `);

    const now = Date.now();
    let addedCount = 0;

    const loadTransaction = db.transaction(() => {
        for (const item of items) {
            // Check history for Read
            const histRead = findHistory.get(userId, item.char_id, 'read') as any;
            let sRead = 0, dRead = 0, nextRead = now;
            if (histRead && histRead.stability) {
                sRead = histRead.stability;
                dRead = histRead.difficulty;
                // Calculate next review: last_reviewed + interval
                // interval(0.9, s) returns days
                const ivl = interval(0.9, sRead);
                const lastReviewed = new Date(histRead.reviewed_at).getTime();
                nextRead = lastReviewed + ivl * 24 * 60 * 60 * 1000;
            }

            // Check history for Write
            const histWrite = findHistory.get(userId, item.char_id, 'write') as any;
            let sWrite = 0, dWrite = 0, nextWrite = now;
            if (histWrite && histWrite.stability) {
                sWrite = histWrite.stability;
                dWrite = histWrite.difficulty;
                const ivl = interval(0.9, sWrite);
                const lastReviewed = new Date(histWrite.reviewed_at).getTime();
                nextWrite = lastReviewed + ivl * 24 * 60 * 60 * 1000;
            }

            const r1 = insert.run(userId, item.char_id, 'read', nextRead, sRead, dRead);
            const r2 = insert.run(userId, item.char_id, 'write', nextWrite, sWrite, dWrite);
            if (r1.changes > 0 || r2.changes > 0) addedCount++;
        }
    });

    loadTransaction();
    res.json({ success: true, added: addedCount, total: items.length });
});

// Delete List
router.delete('/lists/:id', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;

    // Check permissions
    const list = db.prepare('SELECT owner_id FROM word_lists WHERE id = ?').get(id) as any;
    if (!list) {
        return res.status(404).json({ error: 'List not found' });
    }

    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(userId) as any;
    const isAdmin = user && Number(user.is_admin) === 1;

    if (list.owner_id !== userId && !isAdmin) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    const deleteTransaction = db.transaction(() => {
        db.prepare('DELETE FROM word_list_items WHERE list_id = ?').run(id);
        db.prepare('DELETE FROM word_lists WHERE id = ?').run(id);
    });

    try {
        deleteTransaction();
        res.json({ success: true });
    } catch (error) {
        console.error('Failed to delete list:', error);
        res.status(500).json({ error: 'Failed to delete list' });
    }
});

// Update List (e.g. toggle public)
router.patch('/lists/:id', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    const { isPublic } = req.body;

    // Check permissions
    const list = db.prepare('SELECT owner_id FROM word_lists WHERE id = ?').get(id) as any;
    if (!list) {
        return res.status(404).json({ error: 'List not found' });
    }

    // Check admin status for public lists
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(userId) as any;
    const isAdmin = user && Number(user.is_admin) === 1;

    if (list.owner_id !== userId && !isAdmin) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    if (isPublic !== undefined) {
        // Only admins can make public? Or maybe owners too now?
        // User request implies they want to do it. Let's allow owners to make it public if they want?
        // Or stick to "Admin only" for public lists to prevent spam?
        // The previous create logic had: `const makePublic = isPublic === 'true' && isAdmin ? 1 : 0;`
        // If the user is asking for it, they probably want to be able to do it.
        // But let's respect the admin check if that's the policy.
        // "make a way on the frontend to modify public of a word list"
        // If I restrict it to admins, and they are an admin, it works.
        // If they are not an admin, they can't.
        // Let's stick to the Admin-only rule for *public* visibility for now to be safe, or check if the user IS an admin.
        // Actually, the user just ran sqlite commands, they are likely the admin/dev.

        if (isPublic && !isAdmin) {
            return res.status(403).json({ error: 'Only admins can make lists public' });
        }

        const val = isPublic ? 1 : 0;
        db.prepare('UPDATE word_lists SET is_public = ? WHERE id = ?').run(val, id);
    }

    res.json({ success: true });
});

// Reset Progress
router.post('/reset', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const deleteProgress = db.transaction(() => {
        db.prepare('DELETE FROM user_progress WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM review_history WHERE user_id = ?').run(userId);
    });

    try {
        deleteProgress();
        res.json({ success: true });
    } catch (error) {
        console.error('Failed to reset progress:', error);
        res.status(500).json({ error: 'Failed to reset progress' });
    }
});

// Clear Queue (Smart Reset)
router.post('/queue/clear', (req, res) => {
    const userId = getUserId(req);
    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
        // Only delete user_progress, keep review_history
        db.prepare('DELETE FROM user_progress WHERE user_id = ?').run(userId);
        res.json({ success: true });
    } catch (error) {
        console.error('Failed to clear queue:', error);
        res.status(500).json({ error: 'Failed to clear queue' });
    }
});

export default router;
