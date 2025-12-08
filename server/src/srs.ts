export interface ReviewItem {
    char: string;
    srs_stage: number;
    next_review: number; // timestamp
    interval: number; // days
    ease_factor: number;
}

// Simple SM-2 implementation
export function calculateNextReview(
    currentStage: number,
    currentEase: number,
    currentInterval: number,
    grade: number // 0-5
): { stage: number; nextReview: number; interval: number; ease: number } {
    let nextInterval: number;
    let nextEase = currentEase;

    if (grade >= 3) {
        if (currentStage === 0) {
            nextInterval = 1;
        } else if (currentStage === 1) {
            nextInterval = 6;
        } else {
            nextInterval = Math.round(currentInterval * currentEase);
        }
        currentStage++;
    } else {
        currentStage = 0;
        nextInterval = 1;
    }

    nextEase = currentEase + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02));
    if (nextEase < 1.3) nextEase = 1.3;

    const nextReview = Date.now() + nextInterval * 24 * 60 * 60 * 1000;

    return {
        stage: currentStage,
        nextReview,
        interval: nextInterval,
        ease: nextEase,
    };
}
