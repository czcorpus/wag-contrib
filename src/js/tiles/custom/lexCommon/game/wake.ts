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
import { emergeDepth } from './periscope.js';
import {
    BOW_HEIGHT,
    BOW_OFFSET,
    BOW_TROUGH,
    BOW_WIDTH,
    PERISCOPE_SINK_DEPTH,
    RIPPLE_AMPLITUDE,
    RIPPLE_COUNT,
    RIPPLE_FULL_SPEED,
    RIPPLE_INTERVAL,
    RIPPLE_LENGTH,
    RIPPLE_LIFE,
    RIPPLE_MIN_SPEED,
    RIPPLE_SPEED,
    RIPPLE_WIDTH,
    SPLASH_FULL_SPEED,
    SPLASH_MIN_INTERVAL,
    SPLASH_MIN_STRENGTH,
    SPLASH_SCALE,
    SPLASH_STRENGTH,
    STERN_OFFSET,
    STERN_WIDTH,
} from './config.js';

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
    /** height multiplier, depends on what made the ripple and how fast */
    strength: number;
    /**
     * Size of the packet: its length, width and speed are multiplied
     * by this (1 = a ripple of the moving periscope, splashes are bigger)
     */
    scale: number;
}

/** beyond 3 widths the envelope is practically zero - skip it */
const RIPPLE_REACH = 3 * RIPPLE_WIDTH;

/** wave number of the ripples (radians per px) */
const RIPPLE_K = (2 * Math.PI) / RIPPLE_LENGTH;

/** beyond this distance from the axis the bow wave is practically zero */
const BOW_REACH = BOW_OFFSET + 3 * BOW_WIDTH;

export interface Wake {
    ripples: Array<Ripple>;
    /** seconds until the next ripple may start */
    timer: number;
    /** emergeDepth() of the periscope in the previous step */
    lastEmergeDepth: number;
    /** the last splash ripple (it may get stronger instead of a new one) */
    lastSplash: Ripple | null;
}

export function createWake(): Wake {
    return {
        // age >= RIPPLE_LIFE means "free slot"
        ripples: Array.from({ length: RIPPLE_COUNT }, () => ({
            x: 0,
            age: RIPPLE_LIFE,
            strength: 0,
            scale: 1,
        })),
        timer: 0,
        lastEmergeDepth: 1,
        lastSplash: null,
    };
}

/** starts a ripple at x in the oldest slot of the pool */
function startRipple(
    wake: Wake,
    x: number,
    strength: number,
    scale: number
): Ripple {
    // a free slot has age >= RIPPLE_LIFE, so it is always among the oldest
    let slot = wake.ripples[0];
    for (const r of wake.ripples) {
        if (r.age > slot.age) {
            slot = r;
        }
    }
    slot.x = x;
    slot.age = 0;
    slot.strength = strength;
    slot.scale = scale;
    return slot;
}

/**
 * Splashes of the emerging periscope: every time it passes its normal
 * height while bouncing (i.e. crosses the water level), it sends
 * a ripple - the faster it goes, the stronger.
 */
function splash(state: GameState, dt: number): void {
    const wake = state.wake;
    const depth = emergeDepth(state.periscope.lift);
    const last = wake.lastEmergeDepth;
    wake.lastEmergeDepth = depth;
    // depth 0 = exactly the end of emerging, not a crossing
    if (state.calm || dt <= 0 || depth === 0 || depth > 0 === last > 0) {
        return;
    }
    const speed = (Math.abs(depth - last) / dt) * PERISCOPE_SINK_DEPTH;
    const strength = SPLASH_STRENGTH * Math.min(1, speed / SPLASH_FULL_SPEED);
    if (strength < SPLASH_MIN_STRENGTH) {
        return;
    }
    // splashes coming quickly one after another would make a dense
    // bunch of crests - a quick bounce only strengthens the last one
    // (the slot may have been reused by a wake ripple in the meantime)
    const recent = wake.lastSplash;
    if (
        recent &&
        recent.scale === SPLASH_SCALE &&
        recent.age < SPLASH_MIN_INTERVAL
    ) {
        recent.strength = Math.max(recent.strength, strength);
        return;
    }
    wake.lastSplash = startRipple(
        wake,
        state.periscope.x,
        strength,
        SPLASH_SCALE
    );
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
    splash(state, dt);
    const p = state.periscope;
    const speed = Math.abs(p.vx);
    // no new ripples on a calm sea (reduced motion) - the existing
    // ones just fade out
    if (state.calm || speed < RIPPLE_MIN_SPEED || wake.timer > 0) {
        return;
    }
    wake.timer = RIPPLE_INTERVAL;
    startRipple(wake, p.x, wakeStrength(state, speed), 1);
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
        const u = Math.abs(x - r.x) - RIPPLE_SPEED * r.scale * r.age;
        const reach = RIPPLE_REACH * r.scale;
        if (u > reach || u < -reach) {
            continue;
        }
        const width = RIPPLE_WIDTH * r.scale;
        const t = r.age / RIPPLE_LIFE;
        // smooth start and end, so ripples neither pop up nor vanish
        const fade = Math.sin(Math.PI * Math.sqrt(t)) * (1 - t);
        const envelope = Math.exp(-(u * u) / (width * width));
        y +=
            RIPPLE_AMPLITUDE *
            r.strength *
            fade *
            envelope *
            Math.sin((RIPPLE_K / r.scale) * u);
    }
    return y;
}
