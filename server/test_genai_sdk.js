const { GoogleGenAI } = require('@google/genai');
const dotenv = require('dotenv');
dotenv.config();

async function run() {
    console.log('Initializing GoogleGenAI...');
    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    console.log('Client keys:', Object.keys(client));

    try {
        // Test JSON Schema
        const schema = {
            type: 'OBJECT',
            properties: {
                foo: { type: 'STRING' }
            }
        };

        const response = await client.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: [{ role: 'user', parts: [{ text: 'Return JSON: {"foo": "bar"}' }] }],
            config: {
                responseMimeType: 'application/json',
                responseSchema: schema
            }
        });

        console.log('Response Text:', JSON.stringify(response, null, 2));
        if (response.candidates && response.candidates[0].content.parts[0].text) {
            console.log('Text:', response.candidates[0].content.parts[0].text);
        }
    } catch (e) {
        console.error('Error:', e);
    }
}

run();
