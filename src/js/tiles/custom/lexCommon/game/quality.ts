/*
 * Copyright 2026 Martin Zimandl <martin.zimandl@gmail.com>
 * Copyright 2026 Institute of the Czech National Corpus,
 *                Faculty of Arts, Charles University
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Quality levels, from the best one. requestAnimationFrame follows the
 * display refresh rate, which is 120 Hz or more on many screens - twice
 * the work for a slow sea animation nobody would notice, so we never
 * go over 60 fps. Phones have 3x screens, but the number of pixels
 * grows with the square (3x = 9 pixels per CSS pixel, 2x = 4), so we
 * never go over 2x either.
 *
 * When a device cannot keep up, the game steps down: fewer pixels first
 * (hardly visible on small sharp screens), fewer frames as a last resort.
 */
export const QUALITY_LEVELS: Array<QualityLevel> = [
    { maxDpr: 2, maxFps: 60 },
    { maxDpr: 1.5, maxFps: 60 },
    { maxDpr: 1, maxFps: 60 },
    { maxDpr: 1, maxFps: 30 },
];

/** how long (s) the frame rate is watched before deciding about quality */
const QUALITY_WINDOW = 2;

/** share of late frames in the window which lowers the quality */
const MAX_LATE_RATIO = 0.2;

/**
 * A frame is late if it came more than this many expected intervals
 * after the previous one (a missed display refresh), or if computing
 * and drawing it alone took more than this share of the interval.
 */
const LATE_INTERVAL = 1.5;
const MAX_WORK_SHARE = 0.75;

/**
 * Time (s) after the start when frames are not judged - the page is
 * still loading and the browser is just optimizing our code.
 */
const QUALITY_WARMUP = 1;

/** a gap (ms) between frames this long is a pause, not a slow frame */
const PAUSE_INTERVAL = 500;

export interface QualityLevel {
    maxDpr: number;
    maxFps: number;
}

export interface QualityWatch {
    /** the current quality level */
    level(): QualityLevel;
    /** index of the current level in QUALITY_LEVELS (0 = best) */
    levelIndex(): number;
    /**
     * Reports a drawn frame: `interval` = ms since the previous drawn
     * frame, `work` = ms spent computing and drawing it. Returns true
     * if the quality has just been lowered (the canvas must be resized).
     */
    frame(interval: number, work: number): boolean;
    /** starts watching again, e.g. after the game loop was paused */
    restart(): void;
}

/**
 * Watches the frame rate and lowers the quality when too many frames
 * are late. Pure logic without DOM, so it can be tested in isolation.
 */
/**
 * After a step down, the share of late frames or the average time
 * between frames must drop at least to this part of what it was -
 * otherwise the step did not help.
 */
const REQUIRED_IMPROVEMENT = 0.8;

/**
 * Watches the frame rate and lowers the quality when too many frames
 * are late. Pure logic without DOM, so it can be tested in isolation.
 *
 * Late frames do not always mean that drawing is too slow - the browser
 * may simply call us less often (power saving mode on phones, an
 * overheated device). Fewer pixels would not help then, only make the
 * picture worse. So every step down is a test: if the next window is not
 * clearly better, the step is taken back and the quality stays as it is.
 */
export function createQualityWatch(): QualityWatch {
    let quality = 0;
    // statistics of the current window (negative time = warm-up)
    let windowTime = -QUALITY_WARMUP;
    let windowFrames = 0;
    let lateFrames = 0;
    /** share of late frames which caused the last step down (null = none) */
    let testedRatio: number | null = null;
    /** average frame interval (s) at that moment */
    let testedInterval = 0;
    /** a step down did not help - no more changes */
    let settled = false;

    const reset = (warmup: number) => {
        windowTime = -warmup;
        windowFrames = 0;
        lateFrames = 0;
    };

    /** a window is over - returns true if the quality has changed */
    const decide = (): boolean => {
        const ratio = lateFrames / Math.max(1, windowFrames);
        const interval = windowTime / Math.max(1, windowFrames);
        if (testedRatio !== null) {
            // fewer late frames, or at least more frames per second
            // (a very slow device may stay "late" even after the step)
            const helped =
                ratio <= REQUIRED_IMPROVEMENT * testedRatio ||
                interval <= REQUIRED_IMPROVEMENT * testedInterval;
            testedRatio = null;
            if (!helped) {
                // back up and stay there
                quality--;
                settled = true;
                return true;
            }
        }
        if (
            !settled &&
            ratio > MAX_LATE_RATIO &&
            quality < QUALITY_LEVELS.length - 1
        ) {
            quality++;
            testedRatio = ratio;
            testedInterval = interval;
            return true;
        }
        return false;
    };

    return {
        level: () => QUALITY_LEVELS[quality],

        levelIndex: () => quality,

        frame: (interval, work) => {
            if (interval > PAUSE_INTERVAL) {
                // e.g. the browser paused us in a background tab
                reset(QUALITY_WARMUP);
                return false;
            }
            if (windowTime < 0) {
                windowTime += interval / 1000;
                return false;
            }
            const expected = 1000 / QUALITY_LEVELS[quality].maxFps;
            if (
                interval > LATE_INTERVAL * expected ||
                work > MAX_WORK_SHARE * expected
            ) {
                lateFrames++;
            }
            windowFrames++;
            windowTime += interval / 1000;
            if (windowTime < QUALITY_WINDOW) {
                return false;
            }
            const changed = decide();
            // the first frames after a change are not typical
            reset(changed ? QUALITY_WARMUP : 0);
            return changed;
        },

        restart: () => reset(QUALITY_WARMUP),
    };
}
