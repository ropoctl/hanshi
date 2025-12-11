import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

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

const jsonSchema = zodToJsonSchema(ResponseSchema, 'mySchema');

console.log(JSON.stringify(jsonSchema, null, 2));
