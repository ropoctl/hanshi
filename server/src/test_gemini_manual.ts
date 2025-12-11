import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import path from 'path';

// Load env from server root
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const SYSTEM_PROMPT = `
You are a Chinese language expert.
For the provided Chinese characters, return a JSON array where EACH character in the input has a corresponding object in the output.

Each object must have the following keys:
- 'char': The character itself.
- 'pinyin': The pinyin with tone marks (e.g., "nǐ hǎo").
- 'meanings': A list of English definitions (array of strings).
- 'compounds': A list of 2-3 common compound words containing this character. Each compound should have:
    - 'hanzi': The compound word.
    - 'pinyin': The pinyin for the compound.
    - 'meaning': The English meaning of the compound.

Example Output Structure:
[
  {
    "char": "好",
    "pinyin": "hǎo",
    "meanings": ["good", "well"],
    "compounds": [
      { "hanzi": "你好", "pinyin": "nǐ hǎo", "meaning": "hello" },
      { "hanzi": "好处", "pinyin": "hǎo chù", "meaning": "benefit" }
    ]
  }
]

CRITICAL: You must output exactly one object for every character in the input string. Do not combine characters. Ensure 'compounds' is an array of OBJECTS, not strings.
`;

const CharacterSchema = z.object({
    char: z.string(),
    pinyin: z.string(),
    meanings: z.array(z.string()),
    compounds: z.array(z.object({
        hanzi: z.string(),
        pinyin: z.string(),
        meaning: z.string()
    }))
});

const ResponseSchema = z.array(CharacterSchema);

const manualSchema = {
    type: 'ARRAY',
    items: {
        type: 'OBJECT',
        properties: {
            char: { type: 'STRING' },
            pinyin: { type: 'STRING' },
            meanings: { type: 'ARRAY', items: { type: 'STRING' } },
            compounds: {
                type: 'ARRAY',
                items: {
                    type: 'OBJECT',
                    properties: {
                        hanzi: { type: 'STRING' },
                        pinyin: { type: 'STRING' },
                        meaning: { type: 'STRING' }
                    },
                    required: ['hanzi', 'pinyin', 'meaning']
                }
            }
        },
        required: ['char', 'pinyin', 'meanings', 'compounds']
    }
};

async function runTest() {
    const chars = '弟房进京介鸡茶姐贵穿'.split('');
    const prompt = `Characters to process: ${chars.join('')}`;

    console.log('--- Config ---');
    console.log('API Key Present:', !!process.env.GEMINI_API_KEY);
    console.log('Chars:', chars.join(''));
    console.log('--------------\n');

    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    try {
        console.log('Sending request to Gemini (New SDK, Manual Schema)...');
        const response = await genAI.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: [{ role: 'user', parts: [{ text: SYSTEM_PROMPT + '\n\n' + prompt }] }],
            config: {
                responseMimeType: "application/json",
                responseSchema: manualSchema
            }
        });

        const text = response.candidates?.[0]?.content?.parts?.[0]?.text;

        console.log('\n--- RAW RESPONSE ---');
        console.log(text);
        console.log('--------------------\n');

        if (!text) throw new Error('No text returned');

        console.log('Parsing with Zod (Strict Schema)...');
        // We use the strict schema again to verify data quality
        const data = ResponseSchema.parse(JSON.parse(text));
        console.log('✅ Validation Successful!');
        console.log('Parsed Data Sample (first item):', JSON.stringify(data[0], null, 2));

    } catch (error) {
        console.error('\n❌ Error:', error);
    }
}

runTest();
