import express from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import db from './database';
import { createJob, getJob } from './gemini';
import { calculateNextReview } from './srs';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Auth Init
router.post('/auth/init', (req, res) => {
    let userId = req.cookies.userId;
    if (!userId) {
        userId = uuidv4();
        res.cookie('userId', userId, { httpOnly: true, maxAge: 365 * 24 * 60 * 60 * 1000 });

        const stmt = db.prepare('INSERT INTO users (id) VALUES (?)');
        stmt.run(userId);
    }
    res.json({ userId });
});

// Upload
router.post('/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
    }

    const text = req.file.buffer.toString('utf-8');
    // Extract unique Chinese characters
    const chars = Array.from(new Set(text.match(/[\u4e00-\u9fa5]/g) || []));

    if (chars.length === 0) {
        res.status(400).json({ error: 'No Chinese characters found' });
        return;
    }

    const jobId = createJob(chars);
    res.json({ jobId, count: chars.length });
});

// Job Progress
router.get('/upload/progress/:jobId', (req, res) => {
    const job = getJob(req.params.jobId);
    if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
    }
    res.json(job);
});

// Get Review Items
router.get('/review', (req, res) => {
    const userId = req.cookies.userId;
    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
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

// Submit Review
router.post('/review', (req, res) => {
    const userId = req.cookies.userId;
    const { char, grade, type } = req.body; // grade: 0-5, type: 'read' | 'write'

    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    if (!type) {
        res.status(400).json({ error: 'Missing review type' });
        return;
    }

    const currentProgress = db.prepare(`
    SELECT * FROM user_progress WHERE user_id = ? AND char_id = ? AND type = ?
  `).get(userId, char, type) as any;

    const currentStage = currentProgress ? currentProgress.srs_stage : 0;
    const currentEase = currentProgress ? currentProgress.ease_factor || 2.5 : 2.5;
    const currentInterval = currentProgress ? currentProgress.interval || 0 : 0;

    const result = calculateNextReview(currentStage, currentEase, currentInterval, grade);

    const stmt = db.prepare(`
    INSERT OR REPLACE INTO user_progress (user_id, char_id, type, srs_stage, next_review, last_reviewed)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

    stmt.run(userId, char, type, result.stage, result.nextReview, Date.now());

    // Log history
    const historyStmt = db.prepare(`
        INSERT INTO review_history (user_id, char_id, type, grade, srs_stage_before, srs_stage_after, reviewed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    historyStmt.run(userId, char, type, grade, currentStage, result.stage, Date.now());

    res.json(result);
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
        const encodedChar = encodeURIComponent(char);
        console.log(`Fetching strokes for ${char} from CDN...`);
        let response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodedChar}.json`);

        if (!response.ok) {
            console.log(`Simplified not found, trying traditional for ${char}...`);
            response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data-traditional@2.0/${encodedChar}.json`);
        }

        if (!response.ok) {
            console.error(`Failed to fetch strokes for ${char}: ${response.status} ${response.statusText}`);
            return res.status(404).json({ error: 'Strokes not found upstream' });
        }
        const data = await response.json();

        // Save to DB
        const update = db.prepare('UPDATE characters SET strokes_data = ? WHERE char = ?');
        update.run(JSON.stringify(data), char);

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

export default router;
