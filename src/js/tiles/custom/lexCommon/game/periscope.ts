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

import type { FloatingWord, GameState } from './simulation.js';
import {
    DIP_APPROACH_DISTANCE,
    DIP_TAU,
    EDGE_PADDING,
    FLOAT_SAMPLES,
    FLOAT_SPAN,
    FLOAT_TAU,
    LIFT_BOUNCE_COUNT,
    LIFT_BOUNCE_DAMPING,
    LIFT_OVERSHOOT,
    LIFT_SPEED,
    MAX_SPEED,
    PERISCOPE_IDLE_RAISE,
    PERISCOPE_SCALE,
    REACH_DOWN,
    REACH_TAU,
    REACH_TOP_MARGIN,
    REACH_UP,
    SIGHT_RANGE,
    SPOT_MIN_AGE,
    SPRING_STIFFNESS,
    TRAVEL_END_DISTANCE,
    TRAVEL_START_DISTANCE,
    TURN_MIN_SPEED,
    TURN_SPEED,
    WANDER_TIME,
    WATCH_DISTANCE,
} from './config.js';

/** logo y placed on the water surface */
export const PERISCOPE_ANCHOR_Y = 112;

/** center of the lens in logo units (u, y) */
export const PERISCOPE_LENS_CENTER: [number, number] = [46, 24];

/**
 * Periscope simulation (pure numbers, same as simulation.ts).
 * Horizontal motion uses a damped spring, turning is a rotation
 * around the vertical axis of the tube.
 */

export interface Periscope {
    x: number;
    /** horizontal speed in px per second */
    vx: number;
    /**
     * Rotation around the vertical axis in radians, within [0, 2π):
     * 0 = looks right, π/2 = looks at the viewer, π = looks left,
     * 3π/2 = looks away from the viewer.
     */
    heading: number;
    /** heading the periscope is turning to (HEADING_RIGHT or HEADING_LEFT) */
    targetHeading: number;
    /** 1 = turns through the front (towards the viewer), -1 = through the back */
    turnDirection: number;
    /** 0 = under water, 1 = fully raised */
    lift: number;
    /**
     * 0 = normal height, 1 = lowered to the level of the watched word
     * (smoothed in time, so the periscope sinks and rises slowly)
     */
    dip: number;
    /**
     * How much (px) the periscope is raised (positive) or lowered
     * (negative) to get closer to the pointer (smoothed in time)
     */
    reach: number;
    /**
     * y of the water level the periscope floats on - smoothed in space
     * and time, so it does not copy every ripple (null = not set yet)
     */
    floatY: number | null;
    /** text of the word the periscope is looking at */
    spotted: string | null;
    /** word chosen to visit when the user does not control the periscope */
    wanderTarget: string | null;
    /** seconds until a new wander target is chosen */
    wanderTimer: number;
    /** on the way to a distant target - then it looks only ahead */
    traveling: boolean;
}

/** critical damping for SPRING_STIFFNESS (see its description) */
const SPRING_DAMPING = 2 * Math.sqrt(SPRING_STIFFNESS);

/** surface height function, passed in to avoid a circular import */
export type SurfaceY = (state: GameState, x: number) => number;

function averageSurface(
    state: GameState,
    x: number,
    surfaceY: SurfaceY
): number {
    let sum = 0;
    for (let i = 0; i < FLOAT_SAMPLES; i++) {
        sum += surfaceY(
            state,
            x - FLOAT_SPAN / 2 + (i * FLOAT_SPAN) / (FLOAT_SAMPLES - 1)
        );
    }
    return sum / FLOAT_SAMPLES;
}

/**
 * Exponential smoothing: each frame move by a fraction of the remaining
 * distance. Using 1 - exp(-dt / tau) instead of a fixed fraction keeps
 * the motion the same at any frame rate (30, 60 or 144 fps).
 */
function updateFloat(
    state: GameState,
    p: Periscope,
    dt: number,
    surfaceY: SurfaceY
): void {
    const target = averageSurface(state, p.x, surfaceY);
    if (p.floatY === null) {
        p.floatY = target;
        return;
    }
    p.floatY += (target - p.floatY) * (1 - Math.exp(-dt / FLOAT_TAU));
}

export const HEADING_RIGHT = 0;
export const HEADING_LEFT = Math.PI;

/**
 * Horizontal component of the viewing direction:
 * 1 = looks right, -1 = looks left, 0 = looks at the viewer.
 */
export function periscopeFacing(p: Periscope): number {
    return Math.cos(p.heading);
}

export function createPeriscope(x: number): Periscope {
    return {
        x,
        vx: 0,
        heading: HEADING_RIGHT,
        targetHeading: HEADING_RIGHT,
        turnDirection: 1,
        lift: 0,
        dip: 0,
        reach: 0,
        floatY: null,
        spotted: null,
        wanderTarget: null,
        wanderTimer: 0,
        traveling: false,
    };
}

function findWord(state: GameState, text: string | null): FloatingWord | null {
    return text === null
        ? null
        : state.words.find((w) => w.text === text) || null;
}

/** a place next to the word, on the side where the periscope already is */
function watchPosition(p: Periscope, w: FloatingWord): number {
    const side = p.x < w.x ? -1 : 1;
    return w.x + side * (w.width / 2 + WATCH_DISTANCE);
}

interface Target {
    x: number;
    /** the word the periscope goes to watch (null = just a place) */
    word: FloatingWord | null;
}

/** the one target object, overwritten every frame (no garbage) */
const currentTarget: Target = { x: 0, word: null };

function setTarget(x: number, word: FloatingWord | null): Target {
    currentTarget.x = x;
    currentTarget.word = word;
    return currentTarget;
}

function chooseTarget(state: GameState, p: Periscope, dt: number): Target {
    // 1) user points at a word - go and watch it
    const hovered = findWord(state, state.hovered);
    if (hovered) {
        return setTarget(watchPosition(p, hovered), hovered);
    }
    // 2) user moves the pointer over the sea - follow it
    if (state.pointer) {
        return setTarget(state.pointer.x, null);
    }
    // 3) nobody plays with us - visit random words
    p.wanderTimer -= dt;
    let target = findWord(state, p.wanderTarget);
    if ((!target || p.wanderTimer <= 0) && state.words.length > 0) {
        target = state.words[Math.floor(state.random() * state.words.length)];
        p.wanderTarget = target.text;
        p.wanderTimer =
            WANDER_TIME.min +
            state.random() * (WANDER_TIME.max - WANDER_TIME.min);
    }
    return target
        ? setTarget(watchPosition(p, target), target)
        : setTarget(p.x, null);
}

/**
 * Which word the periscope looks at:
 * 1) the one under the pointer always wins,
 * 2) the user plays with the periscope (pointer over the canvas, but
 *    not on a word) - none, it only follows the pointer,
 * 3) on the way somewhere - none, it looks ahead,
 * 4) when it came to visit a word on its own - that word,
 * 5) otherwise the nearest one in sight.
 */
function findSpotted(state: GameState, p: Periscope): FloatingWord | null {
    const hovered = findWord(state, state.hovered);
    if (hovered) {
        return hovered;
    }
    if (state.pointer || p.traveling) {
        return null;
    }
    const visited = findWord(state, p.wanderTarget);
    if (visited) {
        return visited;
    }
    let best: FloatingWord | null = null;
    let bestDist = SIGHT_RANGE;
    for (const w of state.words) {
        const dist = Math.abs(w.x - p.x) - w.width / 2;
        if (dist < bestDist && w.age > SPOT_MIN_AGE) {
            best = w;
            bestDist = dist;
        }
    }
    return best;
}

/**
 * How deep under its normal height the periscope is while emerging, as
 * a share of the full depth (1 = fully under water, 0 = normal height,
 * negative = above it). Emerging is a damped oscillation around the
 * normal height: a jump out of the water, a few bounces and settling;
 * the (1 - t) factor makes it end exactly at the normal height when
 * lift reaches 1.
 */
export function emergeDepth(lift: number): number {
    const swing =
        Math.exp(-LIFT_BOUNCE_DAMPING * lift) *
        Math.cos(2 * Math.PI * LIFT_BOUNCE_COUNT * lift) *
        (1 - lift);
    return swing < 0 ? swing * LIFT_OVERSHOOT : swing;
}

/**
 * Where the periscope wants to be vertically (see Periscope.reach):
 * it raises its lens towards the pointer above it or lowers it towards
 * the pointer below, within REACH_UP and REACH_DOWN of its normal height.
 */
function pointerReach(state: GameState, p: Periscope): number {
    if (!state.pointer || p.floatY === null) {
        return 0;
    }
    // lens position at the normal (not watching) height
    const lensY =
        p.floatY -
        PERISCOPE_IDLE_RAISE +
        (PERISCOPE_LENS_CENTER[1] - PERISCOPE_ANCHOR_Y) * PERISCOPE_SCALE;
    // the head must stay in the canvas
    const maxUp = Math.max(0, Math.min(REACH_UP, lensY - REACH_TOP_MARGIN));
    return Math.max(-REACH_DOWN, Math.min(maxUp, lensY - state.pointer.y));
}

export function stepPeriscope(
    state: GameState,
    dt: number,
    surfaceY: SurfaceY
): void {
    const p = state.periscope;
    p.lift = Math.min(1, p.lift + LIFT_SPEED * dt);
    // while emerging, it just jumps out of the water where it is -
    // no travelling, no watching words
    const emerging = p.lift < 1;

    const minX = EDGE_PADDING;
    const maxX = state.width - EDGE_PADDING;
    const target = emerging ? setTarget(p.x, null) : chooseTarget(state, p, dt);
    const targetX = Math.max(minX, Math.min(maxX, target.x));
    const distance = Math.abs(targetX - p.x);
    p.traveling = p.traveling
        ? distance > TRAVEL_END_DISTANCE
        : distance > TRAVEL_START_DISTANCE;

    // semi-implicit Euler integration: first update velocity from
    // acceleration, then position from the *new* velocity - simple
    // and (unlike the plain Euler method) stable for springs
    const accel = SPRING_STIFFNESS * (targetX - p.x) - SPRING_DAMPING * p.vx;
    p.vx += accel * dt;
    p.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, p.vx));
    p.x += p.vx * dt;
    updateFloat(state, p, dt, surfaceY);

    const spotted = emerging ? null : findSpotted(state, p);
    p.spotted = spotted ? spotted.text : null;

    // when watching a word, it sinks a bit to look at it from closer
    // to its level - already on the way, gradually as it gets near
    const approach = target.word
        ? 1 - (distance - TRAVEL_END_DISTANCE) / DIP_APPROACH_DISTANCE
        : 0;
    const dipTarget = Math.max(
        0,
        Math.min(1, approach),
        spotted && !p.traveling ? 1 : 0
    );
    p.dip += (dipTarget - p.dip) * (1 - Math.exp(-dt / DIP_TAU));

    // without a word to watch, it stretches towards the pointer
    const reachTarget = emerging || target.word ? 0 : pointerReach(state, p);
    p.reach += (reachTarget - p.reach) * (1 - Math.exp(-dt / REACH_TAU));

    // look at the spotted word, otherwise in the direction of travel
    let desired = p.targetHeading;
    if (spotted) {
        desired = spotted.x >= p.x ? HEADING_RIGHT : HEADING_LEFT;
    } else if (Math.abs(p.vx) > TURN_MIN_SPEED) {
        desired = p.vx > 0 ? HEADING_RIGHT : HEADING_LEFT;
    }
    if (desired !== p.targetHeading) {
        p.turnDirection = isTurning(p)
            ? // changed mind in the middle of a turn - go back the short way
              Math.sign(signedAngle(desired - p.heading)) || 1
            : // a new turn - through the front or the back, by chance
              state.random() < 0.5
              ? 1
              : -1;
        p.targetHeading = desired;
    }
    rotateTowardsTarget(p, TURN_SPEED * dt);
}

const TWO_PI = 2 * Math.PI;

/** angle normalized to [0, 2π) */
function normalizeAngle(a: number): number {
    return ((a % TWO_PI) + TWO_PI) % TWO_PI;
}

/** angle normalized to [-π, π) - the shortest rotation */
function signedAngle(a: number): number {
    return normalizeAngle(a + Math.PI) - Math.PI;
}

function isTurning(p: Periscope): boolean {
    return Math.abs(signedAngle(p.targetHeading - p.heading)) > 1e-6;
}

/**
 * Rotate in `turnDirection` by at most `maxStep` radians. The remaining
 * angle is measured in the direction of rotation, so it can be almost
 * a full circle - that is the "long way" through the back or the front.
 */
function rotateTowardsTarget(p: Periscope, maxStep: number): void {
    const remaining = normalizeAngle(
        (p.targetHeading - p.heading) * p.turnDirection
    );
    if (remaining < 1e-6) {
        p.heading = p.targetHeading;
        return;
    }
    const step = Math.min(remaining, maxStep);
    p.heading = normalizeAngle(p.heading + step * p.turnDirection);
}
