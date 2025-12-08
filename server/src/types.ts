export interface CharacterMetadata {
    char: string;
    pinyin: string; // Toned pinyin
    meanings: string[];
    compounds: {
        hanzi: string;
        pinyin: string;
        meaning: string;
    }[];
}

export interface ProcessingJob {
    id: string;
    total: number;
    processed: number;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    error?: string;
}
