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

/*
 * All the tunable parameters of the Slovoskop game in one place.
 * Units: px = CSS pixels, s = seconds, logo units = coordinates of the
 * Slovoskop logo SVG (the periscope is drawn at PERISCOPE_SCALE of it).
 *
 * Values derived from these (e.g. spring damping, ripple reach) are
 * computed in the modules which use them.
 */

import type { Wave } from './simulation.js';

export const DEFAULT_WORDS = [
    'chobotnice',
    'čmelák',
    'škrkavka',
    'zmrzlina',
    'kokrhat',
    'bublina',
    'skřítek',
    'rozmar',
    'pštros',
    'vrkat',
    'mlsný',
    'šnek',
    'pohádka',
    'štěstí',
    'kormidlo',
    'maják',
];

export interface Palette {
    seaTop: string;
    seaBottom: string;
    word: string;
    /** word the periscope looks at */
    wordSpotted: string;
    periscope: string;
    /** the red head */
    periscopeAccent: string;
    periscopeGlass: string;
    /**
     * opacity of the periscope parts under the water surface (words use
     * UNDERWATER_OPACITY); the light periscope of the dark theme stands
     * out against the dark sea, so it needs less
     */
    periscopeUnderwater: number;
}

export interface QualityLevel {
    maxDpr: number;
    maxFps: number;
}

export interface Range {
    min: number;
    max: number;
}

// -------------------- sea -------------------------------------------------

/** y of the calm sea surface as a ratio of the canvas height */
export const SEA_LEVEL_RATIO = 0.45;

/** wave speed and amplitude multipliers in calm mode (reduced motion) */
export const CALM_WAVE_SPEED = 0.25;
export const CALM_WAVE_AMPLITUDE = 0.35;

/**
 * Waves of the sea - their sum is the surface. Lengths are "unrelated"
 * (no common multiples), so the sum does not look periodic.
 * amplitude = height (px), length = distance between crests (px),
 * speed = horizontal speed (px/s, negative = to the left),
 * phase = initial shift (radians).
 */
export const WAVES: ReadonlyArray<Wave> = [
    { amplitude: 4.5, length: 220, speed: 24, phase: 0 },
    { amplitude: 2.2, length: 97, speed: -14, phase: 1.3 },
    { amplitude: 1.1, length: 41, speed: 36, phase: 2.1 },
];

/**
 * The CSS background of the canvas shows the sky color down to
 * SEA_LEVEL_RATIO minus this (ratio of the height) - it must stay
 * above the highest possible crest (waves + wake).
 */
export const CSS_SKY_MARGIN = 0.1;

// -------------------- words -----------------------------------------------

/** font size of floating words in px (used for hit testing) */
export const WORD_FONT_SIZE = 27;

/** max. number of words floating at the same time */
export const MAX_WORDS = 5;

/** time needed for a word to emerge/submerge (seconds) */
export const FADE_TIME = 1.2;

/** min. free space between two words in px */
export const WORD_GAP = 24;

/**
 * Min. distance (px) of a new word's edge from the periscope axis
 * (the head with the lens reaches ~23 px to both sides) - a word
 * must not emerge right under the periscope.
 */
export const PERISCOPE_CLEARANCE = 40;

/** number of surface samples under a word used to fit its pose */
export const POSE_SAMPLES = 9;

/**
 * How much the word bends with the surface: 0 = rigid plank,
 * 1 = every letter follows the water exactly (a ribbon).
 */
export const WORD_FLEX = 0.65;

/** how deep (px) is the text baseline under the surface */
export const WORD_DRAFT = 0;

/** how deep (px) the word sinks when it disappears */
export const WORD_SINK_DEPTH = 50;

/** opacity of word parts under the water surface */
export const UNDERWATER_OPACITY = 0.3;

/** width (px) of the outline around words, in the background color */
export const WORD_OUTLINE_WIDTH = 1;

/** CSS font weight of the words */
export const WORD_FONT_WEIGHT = 600;

/** how long (s) a word stays on the surface (random in the range) */
export const WORD_LIFETIME: Range = { min: 8, max: 14 };

/** time (s) between two attempts to spawn a new word (random in the range) */
export const SPAWN_INTERVAL: Range = { min: 0.8, max: 2.5 };

/**
 * max. time (s) the first word waits for the words to load - the game
 * starts with fallback words and we do not want them on the surface
 * if the loaded ones come a moment later
 */
export const FIRST_SPAWN_DELAY = 2;

/** time (s) from loading the words to the first word (if it came sooner) */
export const FIRST_SPAWN_AFTER_LOAD = 0.3;

/** max. horizontal drift speed of a word (px/s, to either side) */
export const WORD_DRIFT_SPEED = 8;

/** words are easier to hit (also by fingers) by this margin (px) */
export const HIT_PADDING = 6;

// -------------------- periscope: motion -----------------------------------

/**
 * Spring stiffness (1/s²). Acceleration towards the target is
 * a = k * distance - c * velocity. With c = 2 * sqrt(k) the spring
 * is "critically damped" - it gets to the target as fast as
 * possible without overshooting and oscillating around it.
 */
export const SPRING_STIFFNESS = 5;

/** max. horizontal speed of the periscope (px/s) */
export const MAX_SPEED = 220;

/**
 * Distances (px) to the target for starting / ending a travel. Two
 * different limits (hysteresis) prevent quick switching back and forth
 * when the distance is just around a single limit.
 */
export const TRAVEL_START_DISTANCE = 40;
export const TRAVEL_END_DISTANCE = 12;

/**
 * The periscope floats on the average surface level under it
 * (sampled over FLOAT_SPAN px) - short ripples average out.
 */
export const FLOAT_SPAN = 70;
export const FLOAT_SAMPLES = 7;

/**
 * Time constant (s) of the vertical smoothing: after FLOAT_TAU seconds
 * the periscope gets ~63 % of the way to the new level. Bigger = calmer,
 * but also more "lagging" behind the waves.
 */
export const FLOAT_TAU = 0.3;

/** how fast the periscope turns (radians per second) */
export const TURN_SPEED = 4.5;

/**
 * How fast the periscope emerges at the beginning (lift units per
 * second, the whole emerging takes 1 / LIFT_SPEED seconds). Meanwhile
 * it stays where it is and does not watch any words.
 */
export const LIFT_SPEED = 1.1;

/**
 * Emerging is a damped oscillation: the periscope jumps out of the water
 * above its normal height and bounces a few times before it settles -
 * quick and a bit comic. Damping says how fast the bouncing fades, count
 * how many swings fit in the whole emerging (2.5 = up, down, up, down,
 * settled).
 */
export const LIFT_BOUNCE_DAMPING = 2.5;
export const LIFT_BOUNCE_COUNT = 2.5;

/**
 * Swings above the normal height are scaled by this - without it the
 * first jump (it starts from PERISCOPE_SINK_DEPTH) would throw the
 * periscope out of a small canvas.
 */
export const LIFT_OVERSHOOT = 0.5;

/** time constant (s) of lowering/raising when watching a word */
export const DIP_TAU = 0.5;

/**
 * Distance (px) from the watching place where the periscope starts
 * to sink on its way to a word - it is fully down when it arrives.
 */
export const DIP_APPROACH_DISTANCE = 160;

/**
 * When the user moves the pointer over the sea (not on a word), the
 * periscope follows it vertically: max. raise (px) above its normal
 * height when the pointer is above the lens...
 */
export const REACH_UP = 40;

/**
 * ...and max. lowering (px) below the normal height when it is below
 * (for comparison: watching a word is PERISCOPE_IDLE_RAISE +
 * PERISCOPE_DIP_DEPTH below it)
 */
export const REACH_DOWN = 45;

/** min. distance (px) of the lens from the top canvas edge when raised */
export const REACH_TOP_MARGIN = 16;

/** time constant (s) of the vertical following of the pointer */
export const REACH_TAU = 1;

/** max. distance (px) of words the periscope notices on its own */
export const SIGHT_RANGE = 240;

/** distance (px) from a word edge where the periscope stops to watch it */
export const WATCH_DISTANCE = 50;

/** horizontal padding (px) the periscope keeps from canvas edges */
export const EDGE_PADDING = 32;

/** how long (s) the periscope watches a word it chose on its own */
export const WANDER_TIME: Range = { min: 4, max: 8 };

/** min. speed (px/s) at which the periscope turns to the direction of travel */
export const TURN_MIN_SPEED = 15;

/** a word must be at least this old (s) to be noticed by the periscope */
export const SPOT_MIN_AGE = 0.5;

// -------------------- periscope: look -------------------------------------

/** colors of the Slovoskop logo */
export const LOGO_BLUE = '#093b79';
export const LOGO_BLUE_DARK_VARIANT = '#ced8e4';
export const LOGO_RED = '#f80d39';

/**
 * Game colors on a light page background (the sky color is taken from
 * the tile background, so it is not here).
 */
export const PALETTE_LIGHT: Palette = {
    seaTop: '#2f68b0',
    seaBottom: LOGO_BLUE,
    word: LOGO_BLUE,
    wordSpotted: LOGO_RED,
    periscope: LOGO_BLUE,
    periscopeAccent: LOGO_RED,
    periscopeGlass: '#7fb8ec',
    periscopeUnderwater: UNDERWATER_OPACITY,
};

/** game colors on a dark page background (the dark logo variant) */
export const PALETTE_DARK: Palette = {
    seaTop: '#0d3a66',
    seaBottom: '#04182e',
    word: LOGO_BLUE_DARK_VARIANT,
    wordSpotted: '#ff4d6a',
    periscope: LOGO_BLUE_DARK_VARIANT,
    periscopeAccent: LOGO_RED,
    periscopeGlass: '#8fc4f0',
    periscopeUnderwater: 0.1,
};

/** logo units -> px */
export const PERISCOPE_SCALE = 0.5;

/** how deep (px) the periscope hides when not raised */
export const PERISCOPE_SINK_DEPTH = 75;

/**
 * How much (px) the periscope sinks when watching a word - the lens
 * (normally ~44 px above water) gets down to the word level.
 */
export const PERISCOPE_DIP_DEPTH = 19;

/**
 * How much (px) higher the periscope is when it does not watch any word
 * (it looks around above the waves). The watching position stays the
 * same, the periscope just moves between the two.
 */
export const PERISCOPE_IDLE_RAISE = 10;

/** depth (logo units) where the periscope vanishes completely under water */
export const UNDERWATER_FADE_DEPTH = 200;

/** logo y where the tube ends (the logo itself ends at y = 141) */
export const PERISCOPE_TUBE_END = 400;

/** the dashed "line of sight" to the word the user points at */
export const SIGHT_LINE = {
    width: 1.5,
    opacity: 0.5,
    dash: [4, 5],
    /** how fast the dashes "flow" (px/s) */
    speed: 20,
};

// -------------------- wake ------------------------------------------------

/** max. number of ripples at the same time (size of the pool) */
export const RIPPLE_COUNT = 8;

/** how long a ripple lives (s) */
export const RIPPLE_LIFE = 2;

/** seconds between two ripples while the periscope moves */
export const RIPPLE_INTERVAL = 0.25;

/** min. periscope speed (px/s) which makes ripples */
export const RIPPLE_MIN_SPEED = 20;

/** periscope speed (px/s) which makes ripples of full strength */
export const RIPPLE_FULL_SPEED = 160;

/** max. height of a ripple (px) */
export const RIPPLE_AMPLITUDE = 3.5;

/** speed of the packet moving away from the source (px/s) */
export const RIPPLE_SPEED = 70;

/** distance between crests inside the packet (px) */
export const RIPPLE_LENGTH = 28;

/** half-width of the packet envelope (px) */
export const RIPPLE_WIDTH = 22;

/** height of the bow wave crest at full speed (px) */
export const BOW_HEIGHT = 10;

/** distance of the crest from the periscope axis (px; tube is ~12 px wide) */
export const BOW_OFFSET = 24;

/** half-width of the crest (px) */
export const BOW_WIDTH = 15;

/** depth of the trough behind the tube relative to the crest height */
export const BOW_TROUGH = 0.4;

/** distance of the trough from the periscope axis (px) */
export const STERN_OFFSET = 18;

/** half-width of the trough (px) */
export const STERN_WIDTH = 16;

/**
 * Splashes of the emerging periscope - a ripple every time it crosses
 * the water level while bouncing. Strength is relative to a ripple
 * of the moving periscope (1 = the same height, RIPPLE_AMPLITUDE).
 */
export const SPLASH_STRENGTH = 3;

/** vertical speed (px/s) which makes a splash of full SPLASH_STRENGTH */
export const SPLASH_FULL_SPEED = 400;

/** weaker splashes are not worth a ripple */
export const SPLASH_MIN_STRENGTH = 0.05;

/**
 * Splash ripples are bigger than the wake ones: their length (distance
 * between crests), width and speed are multiplied by this.
 */
export const SPLASH_SCALE = 1.7;

/**
 * Min. time (s) between two splash ripples - a quicker bounce only
 * makes the previous ripple stronger, so the crests are not too dense.
 */
export const SPLASH_MIN_INTERVAL = 0.35;

// -------------------- rendering & quality ---------------------------------

/** horizontal distance between sampled surface points in px */
export const SURFACE_STEP = 8;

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
export const QUALITY_LEVELS: ReadonlyArray<QualityLevel> = [
    { maxDpr: 2, maxFps: 60 },
    { maxDpr: 1.5, maxFps: 60 },
    { maxDpr: 1, maxFps: 60 },
    { maxDpr: 1, maxFps: 30 },
];

/** how long (s) the frame rate is watched before deciding about quality */
export const QUALITY_WINDOW = 2;

/** share of late frames in the window which lowers the quality */
export const MAX_LATE_RATIO = 0.2;

/**
 * A frame is late if it came more than this many expected intervals
 * after the previous one (a missed display refresh), or if computing
 * and drawing it alone took more than this share of the interval.
 */
export const LATE_INTERVAL = 1.5;

export const MAX_WORK_SHARE = 0.75;

/**
 * Time (s) after the start when frames are not judged - the page is
 * still loading and the browser is just optimizing our code.
 */
export const QUALITY_WARMUP = 1;

/** a gap (ms) between frames this long is a pause, not a slow frame */
export const PAUSE_INTERVAL = 500;

/**
 * After a step down, the share of late frames or the average time
 * between frames must drop at least to this part of what it was -
 * otherwise the step did not help.
 */
export const REQUIRED_IMPROVEMENT = 0.8;

// -------------------- game loop -------------------------------------------

/** max. simulation step in seconds */
export const MAX_DT = 0.1;

/** how often (ms) the debug panel is updated */
export const DEBUG_PERIOD = 500;
