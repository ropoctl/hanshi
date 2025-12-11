import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getReviewItems, submitReview } from '../api';
import HanziWriterWrapper from '../components/HanziWriter';

interface ReviewItem {
    char: string;
    pinyin: string; // JSON string
    meanings: string; // JSON string
    compounds: string; // JSON string
    srs_stage: number | null;
    type: 'read' | 'write';
}

const Practice: React.FC = () => {
    const [items, setItems] = useState<ReviewItem[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [mode, setMode] = useState<'write' | 'read'>('write');
    const [subMode, setSubMode] = useState<'study' | 'quiz'>('quiz'); // Default to quiz (memory drill)
    const [hintUsed, setHintUsed] = useState(false);
    const [revealed, setRevealed] = useState(false);
    const [complete, setComplete] = useState(false);
    const [mistakes, setMistakes] = useState(0);
    const navigate = useNavigate();

    useEffect(() => {
        loadItems();
    }, []);

    const loadItems = async () => {
        try {
            const data = await getReviewItems();
            setItems(data);
            if (data.length > 0) {
                setMode(data[0].type);
            }
        } catch (error) {
            console.error('Failed to load items:', error);
        }
    };

    const handleNext = () => {
        if (currentIndex < items.length - 1) {
            const nextIndex = currentIndex + 1;
            setCurrentIndex(nextIndex);
            setRevealed(false);
            setComplete(false);
            setSubMode('quiz'); // Default to quiz
            setHintUsed(false); // Reset hint
            setMistakes(0); // Reset mistakes
            setMode(items[nextIndex].type);
        } else {
            alert('Session Complete!');
            navigate('/');
        }
    };

    const handleSubmit = async (grade: number) => {
        const item = items[currentIndex];
        await submitReview(item.char, grade, item.type);
        handleNext();
    };

    const handlePeek = () => {
        setSubMode('study');
        setHintUsed(true);
    };

    const handleMistake = () => {
        setMistakes(prev => prev + 1);
    };

    const getAutoGrade = () => {
        if (hintUsed) return 1; // Hard
        if (mistakes <= 1) return 5; // Easy (Excellent) - Allow 1 slip-up
        if (mistakes <= 5) return 3; // Good - Allow a few struggles
        return 1; // Hard (Too many mistakes)
    };

    if (items.length === 0) {
        return (
            <div className="card">
                <h1>No reviews due!</h1>
                <button className="btn btn-secondary" onClick={() => navigate('/')}>Back Home</button>
            </div>
        );
    }

    const item = items[currentIndex];
    let pinyin = '';
    let meanings: string[] = [];
    try {
        pinyin = JSON.parse(item.pinyin);
        meanings = JSON.parse(item.meanings);
        if (!Array.isArray(meanings)) meanings = [];
    } catch (e) {
        console.error('Error parsing metadata:', e);
    }
    let compounds = [];
    try {
        compounds = JSON.parse(item.compounds);
        // Handle double-encoded JSON or array of strings
        if (Array.isArray(compounds) && compounds.length > 0 && typeof compounds[0] === 'string') {
            compounds = compounds.map(c => {
                try { return typeof c === 'string' ? JSON.parse(c) : c; } catch (e) { return null; }
            }).filter(c => c);
        }
    } catch (e) {
        console.error('Error parsing compounds:', e);
    }

    return (
        <div className="card" style={{ maxWidth: '600px', margin: '0 auto' }}>
            <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                    onClick={() => navigate('/')}
                    style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-color)',
                        cursor: 'pointer',
                        fontSize: '1.2rem',
                        opacity: 0.7
                    }}
                >
                    ← Home
                </button>
                <span>{currentIndex + 1} / {items.length}</span>
                <span style={{ fontSize: '0.9rem', opacity: 0.7 }}>Mode: {mode === 'write' ? 'Writing' : 'Reading'}</span>
            </div>

            {mode === 'write' ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <h2 style={{ color: 'var(--accent-color)', marginBottom: '0.5rem' }}>{pinyin}</h2>
                    <p style={{ marginBottom: '2rem', fontStyle: 'italic' }}>{meanings.join(', ')}</p>

                    {subMode === 'study' ? (
                        <div style={{ animation: 'fadeIn 0.5s' }}>
                            <HanziWriterWrapper
                                char={item.char}
                                quiz={false}
                                showOutline={true}
                            />
                            <div style={{ marginTop: '2rem' }}>
                                <button className="btn btn-primary" onClick={() => setSubMode('quiz')}>Ready to Write</button>
                            </div>
                        </div>
                    ) : (
                        <div style={{ animation: 'fadeIn 0.5s' }}>
                            <HanziWriterWrapper
                                char={item.char}
                                quiz={true}
                                showOutline={false} // Hide outline for memory drill
                                onComplete={() => setComplete(true)}
                                onMistake={handleMistake}
                            />

                            {complete && (
                                <div style={{ marginTop: '2rem', animation: 'fadeIn 0.5s' }}>
                                    <p style={{ color: getAutoGrade() >= 5 ? '#4ade80' : getAutoGrade() >= 3 ? '#eab308' : '#ef4444', fontWeight: 'bold', fontSize: '1.2rem' }}>
                                        {getAutoGrade() >= 5 ? 'Excellent!' : getAutoGrade() >= 3 ? 'Good!' : 'Hard'}
                                    </p>
                                    <button className="btn btn-primary" onClick={() => handleSubmit(getAutoGrade())}>Next</button>
                                </div>
                            )}

                            {!complete && (
                                <div style={{ marginTop: '1rem' }}>
                                    <button
                                        style={{ background: 'transparent', border: 'none', color: 'var(--text-color)', cursor: 'pointer', opacity: 0.5 }}
                                        onClick={handlePeek}
                                    >
                                        Peek (Hint)
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    {!revealed ? (
                        <div
                            onClick={() => setRevealed(true)}
                            style={{
                                fontSize: '8rem',
                                cursor: 'pointer',
                                padding: '2rem',
                                border: '2px dashed var(--glass-border)',
                                borderRadius: '1rem',
                                marginBottom: '2rem'
                            }}
                        >
                            {item.char}
                        </div>
                    ) : (
                        <div style={{ animation: 'fadeIn 0.5s' }}>
                            <h1 style={{ fontSize: '6rem', margin: 0 }}>{item.char}</h1>
                            <h2 style={{ color: 'var(--accent-color)' }}>{pinyin}</h2>
                            <p style={{ fontSize: '1.2rem' }}>{meanings.join(', ')}</p>

                            {compounds.length > 0 && (
                                <div style={{ marginTop: '2rem', textAlign: 'left', background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '0.5rem' }}>
                                    <p style={{ opacity: 0.7, fontSize: '0.9rem' }}>Compounds:</p>
                                    {compounds.map((c: any, i: number) => (
                                        <div key={i} style={{ marginBottom: '0.5rem' }}>
                                            <span style={{ color: 'var(--secondary-color)' }}>{c.hanzi}</span> ({c.pinyin}): {c.meaning}
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                                <button className="btn btn-hard" onClick={() => handleSubmit(1)}>Hard</button>
                                <button className="btn btn-good" onClick={() => handleSubmit(3)}>Good</button>
                                <button className="btn btn-easy" onClick={() => handleSubmit(5)}>Easy</button>
                            </div>
                        </div>
                    )}
                    {!revealed && <p style={{ opacity: 0.7 }}>Tap to reveal</p>}
                </div>
            )}
        </div>
    );
};

export default Practice;
