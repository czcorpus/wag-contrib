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

import type { GameState } from './simulation.js';

/**
 * Wake of the moving periscope. While moving, the periscope now and
 * then drops a "ripple source" at its position. Each source sends
 * a small wave packet to both sides: a few crests under a bell-shaped
 * envelope, moving away from the source, fading with time.
 *
 *   y(x) = A * s * fade(age) * exp(-(d - r)² / W²) * sin(k * (d - r))
 *
 * where d = |x - source| and r = RIPPLE_SPEED * age is how far the
 * packet got. The periscope is faster than the ripples, so it leaves
 * them behind - a 1D version of the V-shaped wake behind a boat.
 *
 * The sources live in a small pool allocated once and reused, so the
 * game loop does not create any garbage.
 *
 * On top of that, the moving periscope pushes a bow wave: a crest just
 * in front of the tube and a small trough behind it, both travelling
 * with the periscope and growing with its speed.
 */
export interface Ripple {
    /** where the ripple started (px) */
    x: number;
    /** seconds since it started */
    age: number;
    /** 0..1, depends on the periscope speed at the moment of creation */
    strength: number;
}

/** max. number of ripples at the same time (size of the pool) */
const RIPPLE_COUNT = 8;

/** how long a ripple lives (s) */
const RIPPLE_LIFE = 2;

/** seconds between two ripples while the periscope moves */
const RIPPLE_INTERVAL = 0.25;

/** min. periscope speed (px/s) which makes ripples */
const RIPPLE_MIN_SPEED = 20;

/** periscope speed (px/s) which makes ripples of full strength */
const RIPPLE_FULL_SPEED = 160;

/** max. height of a ripple (px) */
const RIPPLE_AMPLITUDE = 3.5;

/** speed of the packet moving away from the source (px/s) */
const RIPPLE_SPEED = 70;

/** distance between crests inside the packet (px) */
const RIPPLE_LENGTH = 28;

/** half-width of the packet envelope (px) */
const RIPPLE_WIDTH = 22;

/** beyond 3 widths the envelope is practically zero - skip it */
const RIPPLE_REACH = 3 * RIPPLE_WIDTH;

const RIPPLE_K = (2 * Math.PI) / RIPPLE_LENGTH;

/** height of the bow wave crest at full speed (px) */
const BOW_HEIGHT = 10;

/** distance of the crest from the periscope axis (px; tube is ~12 px wide) */
const BOW_OFFSET = 24;

/** half-width of the crest (px) */
const BOW_WIDTH = 15;

/** depth of the trough behind the tube relative to the crest height */
const BOW_TROUGH = 0.4;

/** distance of the trough from the periscope axis (px) */
const STERN_OFFSET = 18;

/** half-width of the trough (px) */
const STERN_WIDTH = 16;

/** beyond this distance from the axis the bow wave is practically zero */
const BOW_REACH = BOW_OFFSET + 3 * BOW_WIDTH;

export interface Wake {
    ripples: Array<Ripple>;
    /** seconds until the next ripple may start */
    timer: number;
}

export function createWake(): Wake {
    return {
        // age >= RIPPLE_LIFE means "free slot"
        ripples: Array.from({ length: RIPPLE_COUNT }, () => ({
            x: 0,
            age: RIPPLE_LIFE,
            strength: 0,
        })),
        timer: 0,
    };
}

/**
 * 0..1 - how strong the wake of the periscope moving at `speed` is
 */
function wakeStrength(state: GameState, speed: number): number {
    return (
        state.periscope.lift *
        Math.max(
            0,
            Math.min(
                1,
                (speed - RIPPLE_MIN_SPEED) /
                    (RIPPLE_FULL_SPEED - RIPPLE_MIN_SPEED)
            )
        )
    );
}

export function stepWake(state: GameState, dt: number): void {
    const wake = state.wake;
    for (const r of wake.ripples) {
        if (r.age < RIPPLE_LIFE) {
            r.age += dt;
        }
    }
    wake.timer -= dt;
    const p = state.periscope;
    const speed = Math.abs(p.vx);
    // no new ripples on a calm sea (reduced motion) - the existing
    // ones just fade out
    if (state.calm || speed < RIPPLE_MIN_SPEED || wake.timer > 0) {
        return;
    }
    wake.timer = RIPPLE_INTERVAL;
    // reuse the oldest slot (a free one has age >= RIPPLE_LIFE,
    // so it is always among the oldest)
    let slot = wake.ripples[0];
    for (const r of wake.ripples) {
        if (r.age > slot.age) {
            slot = r;
        }
    }
    slot.x = p.x;
    slot.age = 0;
    slot.strength = wakeStrength(state, speed);
}

/**
 * The bow wave: crest in front of the periscope, trough behind it
 * (canvas y grows downwards, so a crest is negative).
 */
function bowY(state: GameState, x: number): number {
    const p = state.periscope;
    const d = x - p.x;
    if (state.calm || d > BOW_REACH || d < -BOW_REACH) {
        return 0;
    }
    const s = wakeStrength(state, Math.abs(p.vx));
    if (s === 0) {
        return 0;
    }
    // distance in the direction of motion (positive = in front)
    const ahead = p.vx > 0 ? d : -d;
    const crest = (ahead - BOW_OFFSET) / BOW_WIDTH;
    const trough = (ahead + STERN_OFFSET) / STERN_WIDTH;
    return (
        BOW_HEIGHT *
        s *
        (BOW_TROUGH * Math.exp(-trough * trough) - Math.exp(-crest * crest))
    );
}

/**
 * Vertical offset of the surface caused by the wake at x (px).
 */
export function wakeY(state: GameState, x: number): number {
    let y = bowY(state, x);
    for (const r of state.wake.ripples) {
        if (r.age >= RIPPLE_LIFE) {
            continue;
        }
        // distance from the packet center
        const u = Math.abs(x - r.x) - RIPPLE_SPEED * r.age;
        if (u > RIPPLE_REACH || u < -RIPPLE_REACH) {
            continue;
        }
        const t = r.age / RIPPLE_LIFE;
        // smooth start and end, so ripples neither pop up nor vanish
        const fade = Math.sin(Math.PI * Math.sqrt(t)) * (1 - t);
        const envelope = Math.exp(-(u * u) / (RIPPLE_WIDTH * RIPPLE_WIDTH));
        y +=
            RIPPLE_AMPLITUDE *
            r.strength *
            fade *
            envelope *
            Math.sin(RIPPLE_K * u);
    }
    return y;
}
