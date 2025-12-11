import { useState } from 'react';
import type { TouchEvent } from 'react';

interface SwipeInput {
    onSwipedLeft?: () => void;
    onSwipedRight?: () => void;
    onSwipedUp?: () => void;
    onSwipedDown?: () => void;
    ignoreSelector?: string;
}

interface SwipeResult {
    onTouchStart: (e: TouchEvent) => void;
    onTouchMove: (e: TouchEvent) => void;
    onTouchEnd: () => void;
}

export default (input: SwipeInput): SwipeResult => {
    const [touchStart, setTouchStart] = useState<{ x: number, y: number } | null>(null);
    const [touchEnd, setTouchEnd] = useState<{ x: number, y: number } | null>(null);

    const minSwipeDistance = 50;

    const onTouchStart = (e: TouchEvent) => {
        // Ignore touches on specific elements if configured
        if (input.ignoreSelector) {
            const target = e.target as HTMLElement;
            if (target.closest(input.ignoreSelector)) {
                return;
            }
        }

        setTouchEnd(null); // Reset touch end
        setTouchStart({
            x: e.targetTouches[0].clientX,
            y: e.targetTouches[0].clientY
        });
    };

    const onTouchMove = (e: TouchEvent) => {
        setTouchEnd({
            x: e.targetTouches[0].clientX,
            y: e.targetTouches[0].clientY
        });
    };

    const onTouchEnd = () => {
        if (!touchStart || !touchEnd) return;

        const distanceX = touchStart.x - touchEnd.x;
        const distanceY = touchStart.y - touchEnd.y;
        const isLeftSwipe = distanceX > minSwipeDistance;
        const isRightSwipe = distanceX < -minSwipeDistance;
        const isUpSwipe = distanceY > minSwipeDistance;
        const isDownSwipe = distanceY < -minSwipeDistance;

        // Check if horizontal swipe is more significant than vertical
        if (Math.abs(distanceX) > Math.abs(distanceY)) {
            if (isLeftSwipe && input.onSwipedLeft) {
                input.onSwipedLeft();
            }
            if (isRightSwipe && input.onSwipedRight) {
                input.onSwipedRight();
            }
        } else {
            if (isUpSwipe && input.onSwipedUp) {
                input.onSwipedUp();
            }
            if (isDownSwipe && input.onSwipedDown) {
                input.onSwipedDown();
            }
        }
    };

    return {
        onTouchStart,
        onTouchMove,
        onTouchEnd
    };
};
