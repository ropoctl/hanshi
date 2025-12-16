// FSRS Algorithm Implementation
// Ported from: https://borretti.me/article/implementing-fsrs-in-100-lines

export const W = [
    0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925,
    1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
];

export enum Grade {
    Forgot = 1,
    Hard = 2,
    Good = 3,
    Easy = 4,
}

const F = 19.0 / 81.0;
const C = -0.5;

export function retrievability(t: number, s: number): number {
    return Math.pow(1.0 + F * (t / s), C);
}

export function interval(r_d: number, s: number): number {
    return (s / F) * (Math.pow(r_d, 1.0 / C) - 1.0);
}

export function s_0(g: Grade): number {
    switch (g) {
        case Grade.Forgot: return W[0];
        case Grade.Hard: return W[1];
        case Grade.Good: return W[2];
        case Grade.Easy: return W[3];
    }
}

function s_success(d: number, s: number, r: number, g: Grade): number {
    const t_d = 11.0 - d;
    const t_s = Math.pow(s, -W[9]);
    const t_r = Math.exp(W[10] * (1.0 - r)) - 1.0;
    const h = g === Grade.Hard ? W[15] : 1.0;
    const b = g === Grade.Easy ? W[16] : 1.0;
    const c = Math.exp(W[8]);
    const alpha = 1.0 + t_d * t_s * t_r * h * b * c;
    return s * alpha;
}

function s_fail(d: number, s: number, r: number): number {
    const d_f = Math.pow(d, -W[12]);
    const s_f = Math.pow(s + 1.0, W[13]) - 1.0;
    const r_f = Math.exp(W[14] * (1.0 - r));
    const c_f = W[11];
    const s_f_val = d_f * s_f * r_f * c_f;
    return Math.min(s_f_val, s);
}

export function next_stability(d: number, s: number, r: number, g: Grade): number {
    if (g === Grade.Forgot) {
        return s_fail(d, s, r);
    } else {
        return s_success(d, s, r, g);
    }
}

function clamp_d(d: number): number {
    return Math.min(Math.max(d, 1.0), 10.0);
}

function d_0(g: Grade): number {
    // Rust: W[4] - f64::exp(W[5] * (g - 1.0)) + 1.0
    // g is 1, 2, 3, 4
    return clamp_d(W[4] - Math.exp(W[5] * (g - 1.0)) + 1.0);
}

function delta_d(g: Grade): number {
    return -W[6] * (g - 3.0);
}

function dp(d: number, g: Grade): number {
    return d + delta_d(g) * ((10.0 - d) / 9.0);
}

export function next_difficulty(d: number, g: Grade): number {
    // Rust: clamp_d(W[7] * d_0(Grade::Easy) + (1.0 - W[7]) * dp(d, g))
    // Wait, the article says:
    // fn difficulty(d: D, g: Grade) -> D { clamp_d(W[7] * d_0(Grade::Easy) + (1.0 - W[7]) * dp(d, g)) }
    // But d_0(Grade::Easy) is a constant for initial difficulty?
    // Actually, looking at the code:
    // fn d_0(g: Grade) -> D { ... } is for initial difficulty.
    // The update rule mixes the initial difficulty of "Easy" (why Easy?) with the updated difficulty.
    // Let's double check the article text if possible, but I'll trust the code snippet provided in the article.
    // W[7] is a mixing factor.
    // d_0(Grade.Easy) seems odd if it's always Easy.
    // Let's re-read the Rust code carefully.
    // fn difficulty(d: D, g: Grade) -> D { clamp_d(W[7] * d_0(Grade::Easy) + (1.0 - W[7]) * dp(d, g)) }
    // Yes, it calls d_0(Grade::Easy).
    // Wait, maybe it means d_0(4.0)?
    // Let's implement it exactly as the Rust code says.
    return clamp_d(W[7] * d_0(Grade.Easy) + (1.0 - W[7]) * dp(d, g));
}

export function initial_difficulty(g: Grade): number {
    return d_0(g);
}

export interface FSRSItem {
    stability: number;
    difficulty: number;
    last_reviewed: number; // timestamp
}

export interface FSRSResult {
    stability: number;
    difficulty: number;
    next_review: number; // timestamp
}

export function schedule(item: FSRSItem | null, grade: Grade, now: number = Date.now()): FSRSResult {
    if (!item) {
        // First review
        const s = s_0(grade);
        const d = initial_difficulty(grade);
        const next_ivl = interval(0.9, s); // Target R=0.9
        return {
            stability: s,
            difficulty: d,
            next_review: now + next_ivl * 24 * 60 * 60 * 1000
        };
    }

    const { stability: s, difficulty: d, last_reviewed } = item;
    const days_elapsed = (now - last_reviewed) / (24 * 60 * 60 * 1000);
    const r = retrievability(days_elapsed, s);

    const new_s = next_stability(d, s, r, grade);
    const new_d = next_difficulty(d, grade);

    const next_ivl = interval(0.9, new_s);

    return {
        stability: new_s,
        difficulty: new_d,
        next_review: now + next_ivl * 24 * 60 * 60 * 1000
    };
}
