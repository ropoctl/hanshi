import React, { useEffect, useRef } from 'react';
import HanziWriter from 'hanzi-writer';

interface HanziWriterProps {
    char: string;
    onComplete?: () => void;
    onMistake?: () => void;
    showOutline?: boolean;
    quiz?: boolean;
}

const HanziWriterWrapper: React.FC<HanziWriterProps> = ({
    char,
    onComplete,
    onMistake,
    showOutline = true,
    quiz = false
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const writerRef = useRef<HanziWriter | null>(null);

    useEffect(() => {
        if (!containerRef.current) return;

        // Clear previous writer
        containerRef.current.innerHTML = '';

        // Calculate size based on window width (responsive)
        const size = Math.min(300, window.innerWidth - 60); // 60px buffer for padding

        writerRef.current = HanziWriter.create(containerRef.current, char, {
            width: size,
            height: size,
            padding: 20,
            showOutline: showOutline,
            strokeAnimationSpeed: 1,
            delayBetweenStrokes: 200,
            strokeColor: '#334155', // Dark slate for strokes
            outlineColor: '#cbd5e1', // Light gray for outline
            drawingWidth: 20,
            drawingColor: '#334155', // Dark slate for drawing trail
            radicalColor: '#16a34a', // Green for radical (if shown)
            showCharacter: !quiz,
            showHintAfterMisses: 3,
            highlightOnComplete: true,
            highlightCompleteColor: '#8b5cf6',
            charDataLoader: (char, onComplete) => {
                fetch(`/api/strokes/${char}`)
                    .then(res => res.json())
                    .then(data => onComplete(data))
                    .catch(err => console.error('Failed to load strokes', err));
            }
        });

        if (quiz) {
            writerRef.current.quiz({
                onComplete: (summary) => {
                    console.log('Quiz complete:', summary);
                    if (onComplete) onComplete();
                },
                onMistake: (strokeData) => {
                    console.log('Mistake:', strokeData);
                    if (onMistake) onMistake();
                }
            });
        } else {
            writerRef.current.animateCharacter();
        }

        return () => {
            // Cleanup if needed (HanziWriter doesn't have a destroy method, but clearing innerHTML helps)
        };
    }, [char, quiz, showOutline]);

    return (
        <div
            ref={containerRef}
            className="hanzi-writer-container"
            style={{
                display: 'inline-block',
                background: 'rgba(255,255,255,0.5)',
                borderRadius: '1rem',
                boxShadow: 'inset 0 0 20px rgba(0,0,0,0.05)'
            }}
        />
    );
};

export default HanziWriterWrapper;
