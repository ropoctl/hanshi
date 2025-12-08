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

    // Get items due for review OR new items (limit 10 new items per session)
    const dueItems = db.prepare(`
    SELECT c.*, up.srs_stage, up.last_reviewed
    FROM characters c
    LEFT JOIN user_progress up ON c.char = up.char_id AND up.user_id = ?
    WHERE (up.next_review < ? OR up.next_review IS NULL)
    LIMIT 20
  `).all(userId, Date.now());

    res.json(dueItems);
});

// Submit Review
router.post('/review', (req, res) => {
    const userId = req.cookies.userId;
    const { char, grade } = req.body; // grade: 0-5

    if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const currentProgress = db.prepare(`
    SELECT * FROM user_progress WHERE user_id = ? AND char_id = ?
  `).get(userId, char) as any;

    const currentStage = currentProgress ? currentProgress.srs_stage : 0;
    const currentEase = currentProgress ? currentProgress.ease_factor || 2.5 : 2.5;
    const currentInterval = currentProgress ? currentProgress.interval || 0 : 0;

    const result = calculateNextReview(currentStage, currentEase, currentInterval, grade);

    const stmt = db.prepare(`
    INSERT OR REPLACE INTO user_progress (user_id, char_id, srs_stage, next_review, last_reviewed)
    VALUES (?, ?, ?, ?, ?)
  `);

    stmt.run(userId, char, result.stage, result.nextReview, Date.now());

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
        INSERT OR IGNORE INTO user_progress (user_id, char_id, srs_stage, next_review, last_reviewed)
        VALUES (?, ?, 0, ?, ?)
    `);

    const now = Date.now();
    let added = 0;

    const insertMany = db.transaction((chars: { char: string }[]) => {
        for (const c of chars) {
            const result = insert.run(userId, c.char, now, now);
            if (result.changes > 0) added++;
        }
    });

    insertMany(allChars);

    res.json({ added, total: allChars.length });
});

export default router;
