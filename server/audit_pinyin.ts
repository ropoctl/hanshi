import db from './src/database';
import dotenv from 'dotenv';

dotenv.config();

console.log('Auditing pinyin/char mismatches...');

const chars = db.prepare('SELECT char, pinyin FROM characters').all() as { char: string, pinyin: string }[];

let deleted = 0;

// Vowels with tones
const tones = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g;

for (const item of chars) {
    if (!item.pinyin) continue;

    let pinyin = '';
    try {
        pinyin = JSON.parse(item.pinyin);
    } catch (e) {
        continue;
    }

    if (item.char.length === 1) {
        // Count tone marks
        const toneCount = (pinyin.match(tones) || []).length;

        // Count syllables roughly (split by vowels?)
        // Better heuristic: if pinyin length > 7 (longest single syllable is 'zhuang'/'chuang' = 6 letters, maybe 7 with tone?)
        // 'zūnzhòng' is 8.
        // 'miàoyǔ' is 6.

        // If tone count > 1, it's definitely > 1 syllable (unless it's a rare case?)
        // Most single chars have 1 tone.

        if (toneCount > 1) {
            console.log(`Deleting ${item.char}: Pinyin ${pinyin} has ${toneCount} tones.`);
            db.prepare('DELETE FROM user_progress WHERE char_id = ?').run(item.char);
            db.prepare('DELETE FROM characters WHERE char = ?').run(item.char);
            deleted++;
        } else if (pinyin.length > 7) {
            // Check for long pinyin without tones (neutral)
            console.log(`Deleting ${item.char}: Pinyin ${pinyin} is too long (${pinyin.length}).`);
            db.prepare('DELETE FROM user_progress WHERE char_id = ?').run(item.char);
            db.prepare('DELETE FROM characters WHERE char = ?').run(item.char);
            deleted++;
        }
    }
}

console.log(`Deleted ${deleted} characters.`);
