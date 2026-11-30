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

import { Color } from 'cnc-tskit';
import { Theme } from '../../../../page/theme.js';
import {
    FloatingWord,
    GameState,
    MeasureText,
    WordPose,
    surfaceY,
    WORD_FONT_SIZE,
    wordBaselineY,
    wordPose,
    wordVisibility,
    SEA_LEVEL_RATIO,
} from './simulation.js';
import { periscopeFacing } from './periscope.js';

export interface GameStyle {
    sky: string;
    seaTop: string;
    seaBottom: string;
    word: string;
    wordSpotted: string;
    periscope: string;
    periscopeAccent: string;
    periscopeGlass: string;
    /** CSS font shorthand used for words (canvas accepts the same syntax) */
    font: string;
}

/** colors of the Slovoskop logo */
const LOGO_BLUE = '#093b79';
const LOGO_BLUE_DARK_VARIANT = '#ced8e4';
const LOGO_RED = '#f80d39';

function isDarkColor(color: string): boolean {
    const [r, g, b] = Color.importColor(1, color);
    // perceived brightness - human eye is most sensitive to green
    return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

/**
 * Game colors derived from the current page theme. The sky blends
 * with the tile background; on a dark background we use the colors
 * of the dark logo variant (light blue instead of the dark one).
 */
export function createGameStyle(theme: Theme): GameStyle {
    const sky = theme.tileBackgroundColor || '#ffffff';
    const font = `600 ${WORD_FONT_SIZE}px ${theme.defaultFontFamily}`;
    if (isDarkColor(sky)) {
        return {
            sky,
            seaTop: '#0d3a66',
            seaBottom: '#04182e',
            word: LOGO_BLUE_DARK_VARIANT,
            wordSpotted: '#ff4d6a',
            periscope: LOGO_BLUE_DARK_VARIANT,
            periscopeAccent: LOGO_RED,
            periscopeGlass: '#8fc4f0',
            font,
        };
    }
    return {
        sky,
        seaTop: '#2f68b0',
        seaBottom: LOGO_BLUE,
        word: LOGO_BLUE,
        wordSpotted: LOGO_RED,
        periscope: LOGO_BLUE,
        periscopeAccent: LOGO_RED,
        periscopeGlass: '#7fb8ec',
        font,
    };
}

/** how deep (px) is the text baseline under the surface */
const WORD_DRAFT = 0;

/** how deep (px) the word sinks when it disappears */
const WORD_SINK_DEPTH = 50;

/**
 * Creates text measuring function for the simulation. Font must be
 * the same as the one used for drawing, otherwise widths will not fit.
 */
export function createMeasure(
    ctx: CanvasRenderingContext2D,
    style: GameStyle
): MeasureText {
    return (text) => {
        ctx.font = style.font;
        return ctx.measureText(text).width;
    };
}

/** horizontal distance between sampled surface points in px */
const SURFACE_STEP = 8;

/** opacity of word parts under the water surface */
const UNDERWATER_OPACITY = 0.3;

/**
 * The CSS background shows the sky color down to this ratio of the
 * height - safely above the highest possible crest (waves + wake).
 */
const CSS_SKY_RATIO = SEA_LEVEL_RATIO - 0.1;

/**
 * Surface heights sampled every SURFACE_STEP px - computed once per
 * frame and shared by all paths along the surface (a reused buffer).
 */
let surfaceSamples = new Float64Array(0);
let surfaceSampleCount = 0;
let surfaceTop = 0;

function sampleSurface(state: GameState): void {
    const count = Math.ceil(state.width / SURFACE_STEP) + 2;
    if (surfaceSamples.length < count) {
        surfaceSamples = new Float64Array(count);
    }
    surfaceSampleCount = count;
    surfaceTop = Infinity;
    for (let i = 0; i < count; i++) {
        const y = surfaceY(state, i * SURFACE_STEP);
        surfaceSamples[i] = y;
        surfaceTop = Math.min(surfaceTop, y);
    }
}

/**
 * Adds the surface polyline (left to right) to the current path.
 * Paths are built directly in the context - unlike a new Path2D object
 * every frame, this does not leave any garbage.
 */
function traceSurface(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < surfaceSampleCount; i++) {
        ctx.lineTo(i * SURFACE_STEP, surfaceSamples[i]);
    }
}

/** the area under the surface */
function traceSea(ctx: CanvasRenderingContext2D, state: GameState): void {
    const right = (surfaceSampleCount - 1) * SURFACE_STEP;
    ctx.beginPath();
    ctx.moveTo(0, state.height);
    traceSurface(ctx);
    ctx.lineTo(right, state.height);
    ctx.closePath();
}

/** the area above the surface, from `top` down */
function traceSky(ctx: CanvasRenderingContext2D, top: number): void {
    const right = (surfaceSampleCount - 1) * SURFACE_STEP;
    ctx.beginPath();
    ctx.moveTo(0, top);
    traceSurface(ctx);
    ctx.lineTo(right, top);
    ctx.closePath();
}

/**
 * The sea gradient is not painted by the canvas at all - filling a
 * large area with a gradient every frame turned out to be the most
 * expensive part of the whole scene. Instead, the gradient is a static
 * CSS background of the canvas element (painted once by the browser)
 * and we only "cut a hole" into the canvas where the sea is.
 */
export function seaBackgroundCSS(style: GameStyle): string {
    // the top part is the sky color, so the canvas looks fine even
    // before its first frame is painted (canvas covers it later);
    // the sky stops above the highest possible wave crest
    const sky = CSS_SKY_RATIO * 100;
    const sea = SEA_LEVEL_RATIO * 100;
    return (
        `linear-gradient(to bottom, ${style.sky} ${sky}%, ` +
        `${style.seaTop} ${sky}%, ${style.seaTop} ${sea}%, ` +
        `${style.seaBottom} 100%)`
    );
}

/** width (px) of the outline around words, in the background color */
const WORD_OUTLINE_WIDTH = 1;

/**
 * Draws all words. Above water the letters get a thin outline in the
 * sky color, so they stay readable over the periscope of the same color.
 * The underwater pass (semi-transparent) is drawn without it.
 *
 * strokeText() is expensive (it almost doubled the frame time), but an
 * outline in the sky color is invisible over the sky anyway - so only
 * letters near the periscope get it.
 */
function drawWords(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    style: GameStyle,
    base: DOMMatrix,
    opacity: number,
    outline: boolean
): void {
    ctx.font = style.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // the stroke is centered on the letter edge - half of it is covered
    // by the fill, so it must be twice as wide as the visible outline;
    // round joins avoid sharp spikes at letter corners
    ctx.lineWidth = 2 * WORD_OUTLINE_WIDTH;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = style.sky;
    const outlineReach = PERISCOPE_REACH * PERISCOPE_SCALE + WORD_OUTLINE_WIDTH;
    for (const w of state.words) {
        const layout = wordLayouts.get(w);
        if (!layout) {
            continue;
        }
        const t = layout.glyphs;
        ctx.globalAlpha = opacity * layout.visibility;
        // outlines of all letters first, then their fills - otherwise
        // the outline of a letter would cut into its left neighbor
        if (outline) {
            for (let i = 0; i < w.glyphs.length; i++) {
                const g = w.glyphs[i];
                if (
                    Math.abs(w.x + g.dx - state.periscope.x) >
                    outlineReach + g.width / 2
                ) {
                    continue;
                }
                const k = 4 * i;
                setRotatedTransform(
                    ctx,
                    base,
                    t[k],
                    t[k + 1],
                    t[k + 2],
                    t[k + 3]
                );
                ctx.strokeText(g.char, 0, layout.sink);
            }
        }
        ctx.fillStyle =
            w.text === state.periscope.spotted ? style.wordSpotted : style.word;
        for (let i = 0; i < w.glyphs.length; i++) {
            const k = 4 * i;
            setRotatedTransform(ctx, base, t[k], t[k + 1], t[k + 2], t[k + 3]);
            ctx.fillText(w.glyphs[i].char, 0, layout.sink);
        }
    }
    ctx.setTransform(base);
    ctx.globalAlpha = 1;
}

/** where and how tilted the letters of a word are in the current frame */
interface WordLayout {
    pose: WordPose;
    visibility: number;
    /** vertical offset of letters (sinking when emerging/submerging) */
    sink: number;
    /** x, y, cos, sin of the tilt - 4 numbers per glyph */
    glyphs: Float64Array;
}

/**
 * Layouts are kept per word for its whole life and only overwritten
 * every frame (a WeakMap forgets them together with the word).
 */
const wordLayouts = new WeakMap<FloatingWord, WordLayout>();

/**
 * Computes positions of all letters once per frame - both the above
 * and under water passes then only draw them.
 */
function layoutWords(state: GameState): void {
    for (const w of state.words) {
        let layout = wordLayouts.get(w);
        if (!layout) {
            layout = {
                pose: { lineY: 0, slope: 0, shift: 0 },
                visibility: 0,
                sink: 0,
                glyphs: new Float64Array(4 * w.glyphs.length),
            };
            wordLayouts.set(w, layout);
        }
        const pose = wordPose(state, w, layout.pose);
        layout.visibility = wordVisibility(w);
        layout.sink = WORD_DRAFT + (1 - layout.visibility) * WORD_SINK_DEPTH;
        const t = layout.glyphs;
        for (let i = 0; i < w.glyphs.length; i++) {
            const g = w.glyphs[i];
            // each letter sits on the bent baseline and is tilted
            // along the chord between baseline points under its edges
            const half = g.width / 2;
            const yLeft = wordBaselineY(state, w, pose, g.dx - half);
            const yRight = wordBaselineY(state, w, pose, g.dx + half);
            // cos and sin of the tilt straight from the chord vector -
            // no need for atan2() followed by cos() and sin()
            const len = Math.hypot(g.width, yRight - yLeft);
            const k = 4 * i;
            t[k] = w.x + g.dx;
            t[k + 1] = wordBaselineY(state, w, pose, g.dx);
            t[k + 2] = g.width / len;
            t[k + 3] = (yRight - yLeft) / len;
        }
    }
}

/**
 * Sets transformation "base, then move to (x, y), then rotate" in one
 * call. It does the same as save() + translate() + rotate() + restore(),
 * but these are surprisingly expensive when called for every letter
 * (save/restore copies the whole drawing state, clipping included).
 *
 * Canvas transformation is a matrix [a c e; b d f]: a point (x, y) goes
 * to (a*x + c*y + e, b*x + d*y + f). Multiplying the base matrix by the
 * translation and the rotation [cos -sin; sin cos] gives:
 */
function setRotatedTransform(
    ctx: CanvasRenderingContext2D,
    base: DOMMatrix,
    x: number,
    y: number,
    cos: number,
    sin: number
): void {
    ctx.setTransform(
        base.a * cos + base.c * sin,
        base.b * cos + base.d * sin,
        base.c * cos - base.a * sin,
        base.d * cos - base.b * sin,
        base.a * x + base.c * y + base.e,
        base.b * x + base.d * y + base.f
    );
}

// -------------------- periscope ------------------------------------------

/*
 * The periscope is the mark from the Slovoskop logo, turned into
 * simple 3D bodies. Coordinates are in logo SVG units, relative to
 * the tube axis:
 *
 *   u - distance along the viewing direction (logo x - 59)
 *   y - vertical position (logo y)
 *   z - depth across the viewing direction
 *
 * All parts (tube, red head, lens) are prisms - their logo
 * outlines (profiles) extruded to the tube thickness.
 * Seen exactly from the side (heading 0) the result is the logo.
 */

type Vec2 = [number, number];

interface Prism {
    /** convex outline in (u, y) */
    profile: Array<Vec2>;
    halfDepth: number;
}

/** half of the tube thickness - the tube has a square cross-section */
const TUBE_HALF_WIDTH = 24;

/**
 * The tall blue rectangle. It is longer than in the logo (which ends
 * at y = 141), because the periscope does not copy every ripple and
 * a short tube could show its end in a deep wave trough. The part
 * under water is erased anyway.
 */
const PERISCOPE_TUBE: Prism = {
    profile: [
        [-24, 57],
        [24, 57],
        [24, 200],
        [-24, 200],
    ],
    halfDepth: TUBE_HALF_WIDTH,
};

/** the red triangle (angled mirror housing) */
const PERISCOPE_HEAD: Prism = {
    profile: [
        [24, 48],
        [24, 0],
        [-24, 48],
    ],
    halfDepth: TUBE_HALF_WIDTH,
};

/** the blue rectangle at the top - an eyepiece looking forward */
const PERISCOPE_LENS: Prism = {
    profile: [
        [33, 0],
        [59, 0],
        [59, 48],
        [33, 48],
    ],
    halfDepth: TUBE_HALF_WIDTH,
};

/** glass on the front face of the lens (u = 59) */
const LENS_GLASS = { y0: 9, y1: 39, halfDepth: 15 };

/** depth (logo units) where the periscope vanishes completely under water */
const UNDERWATER_FADE_DEPTH = 30;

/** logo y placed on the water surface */
const PERISCOPE_ANCHOR_Y = 112;

/** center of the lens in (u, y) */
const PERISCOPE_LENS_CENTER: Vec2 = [46, 24];

/** logo units -> px */
const PERISCOPE_SCALE = 0.5;

/**
 * Max. horizontal distance (logo units) of any periscope point from its
 * axis, in any rotation: the lens corner at u = 59, z = ±24.
 */
const PERISCOPE_REACH = Math.hypot(59, TUBE_HALF_WIDTH);

/** how deep (px) the periscope hides when not raised */
const PERISCOPE_SINK_DEPTH = 75;

/**
 * How much (px) the periscope sinks when watching a word - the lens
 * (normally ~44 px above water) gets down to the word level.
 */
const PERISCOPE_DIP_DEPTH = 19;

/**
 * Direction towards the light in (screen x, screen y, depth) -
 * from the upper left and in front of the scene (y grows down,
 * depth grows towards the viewer).
 */
const LIGHT = (() => {
    const v = [-0.45, -0.55, 0.7];
    const len = Math.hypot(...v);
    return v.map((c) => c / len);
})();

/**
 * Faces turned towards the light get lighter, the others darker.
 * The side face seen at heading 0 keeps exactly the logo color.
 */
const NEUTRAL_BRIGHTNESS = LIGHT[2];

/** rotation of the periscope around its vertical axis */
interface ViewRotation {
    cos: number;
    sin: number;
}

/**
 * Orthographic projection of a model point to the screen: rotate
 * (u, z) around the vertical axis and forget the depth. Vertical
 * coordinate does not change at all.
 */
function projectX(rot: ViewRotation, u: number, z: number): number {
    return u * rot.cos - z * rot.sin;
}

/**
 * Depth component of a rotated face normal (nu, 0, nz): > 0 means the
 * face looks towards the viewer, otherwise it is hidden.
 */
function faceTowardsViewer(rot: ViewRotation, nu: number, nz: number): number {
    return nu * rot.sin + nz * rot.cos;
}

/**
 * Brightness of a face with model normal (nu, ny, nz) - the dot
 * product of the rotated normal and the light direction.
 */
function faceBrightness(
    rot: ViewRotation,
    nu: number,
    ny: number,
    nz: number
): number {
    const x = nu * rot.cos - nz * rot.sin;
    return (
        x * LIGHT[0] + ny * LIGHT[1] + faceTowardsViewer(rot, nu, nz) * LIGHT[2]
    );
}

const rgbCache = new Map<string, [number, number, number]>();

function toRGB(color: string): [number, number, number] {
    let rgb = rgbCache.get(color);
    if (!rgb) {
        const [r, g, b] = Color.importColor(1, color);
        rgb = [r, g, b];
        rgbCache.set(color, rgb);
    }
    return rgb;
}

/**
 * Shading = mixing the base color with white (lit faces) or black
 * (faces in shadow). Each face is filled only once with the final
 * color - this matters for the semi-transparent underwater pass,
 * where a second (shading) layer would not cover the first one.
 */
function mixShade(color: string, brightness: number, alpha: number): string {
    const delta = brightness - NEUTRAL_BRIGHTNESS;
    const [r, g, b] = toRGB(color);
    const [target, amount] =
        delta > 0
            ? [255, Math.min(0.5, delta * 0.5)]
            : [0, Math.min(0.6, -delta * 0.45)];
    const mix = (c: number) => Math.round(c + (target - c) * amount);
    return `rgba(${mix(r)}, ${mix(g)}, ${mix(b)}, ${alpha})`;
}

/**
 * Brightness is in [-1, 1]; rounded to this many levels, the color
 * difference between two neighbors is invisible.
 */
const SHADE_LEVELS = 128;

/**
 * Shaded colors are cached - otherwise every face would build a new
 * color string every frame, and all that garbage must be collected
 * later (on slow phones the collection is a visible hiccup).
 */
const shadeCache = new Map<string, Array<string>>();

/** shaded color, opaque (alpha 1) or fully transparent (alpha 0) */
function shadeColor(
    color: string,
    brightness: number,
    alpha: 0 | 1 = 1
): string {
    const key = alpha === 1 ? color : color + '/0';
    let levels = shadeCache.get(key);
    if (!levels) {
        levels = new Array(SHADE_LEVELS + 1);
        shadeCache.set(key, levels);
    }
    const level = Math.round(
        ((Math.max(-1, Math.min(1, brightness)) + 1) / 2) * SHADE_LEVELS
    );
    let shaded = levels[level];
    if (shaded === undefined) {
        shaded = mixShade(color, (level / SHADE_LEVELS) * 2 - 1, alpha);
        levels[level] = shaded;
    }
    return shaded;
}

/**
 * Vertical range (in the current drawing units) where faces fade out
 * from fully opaque to fully transparent; null = no fading.
 */
type Fade = { from: number; to: number } | null;

/** fills the current path (built by the caller) with the shaded color */
function fillShaded(
    ctx: CanvasRenderingContext2D,
    color: string,
    brightness: number,
    fade: Fade
): void {
    if (fade) {
        // the same color, only its alpha goes to zero;
        // a gradient on such a small area is cheap
        const gradient = ctx.createLinearGradient(0, fade.from, 0, fade.to);
        gradient.addColorStop(0, shadeColor(color, brightness));
        gradient.addColorStop(1, shadeColor(color, brightness, 0));
        ctx.fillStyle = gradient;
    } else {
        ctx.fillStyle = shadeColor(color, brightness);
    }
    ctx.fill();
}

/** side face of a prism - an edge of the profile extruded along z */
interface PrismFace {
    au: number;
    ay: number;
    bu: number;
    by: number;
    /** outward unit normal (its z component is 0) */
    nu: number;
    ny: number;
}

/**
 * Everything about a prism that does not change between frames -
 * computed once, so drawing does not create any objects.
 */
interface PrismData {
    prism: Prism;
    faces: Array<PrismFace>;
    /** u of the profile center */
    centerU: number;
}

function preparePrism(prism: Prism): PrismData {
    const pts = prism.profile;
    const cu = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
    const cy = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;
    const faces = pts.map(([au, ay], i) => {
        const [bu, by] = pts[(i + 1) % pts.length];
        // a perpendicular to the edge, flipped to point outwards
        let nu = by - ay;
        let ny = -(bu - au);
        if (nu * ((au + bu) / 2 - cu) + ny * ((ay + by) / 2 - cy) < 0) {
            nu = -nu;
            ny = -ny;
        }
        const len = Math.hypot(nu, ny);
        return { au, ay, bu, by, nu: nu / len, ny: ny / len };
    });
    return { prism, faces, centerU: cu };
}

/** depth of the prism center (bigger = closer to the viewer) */
function prismDepth(rot: ViewRotation, data: PrismData): number {
    // the center lies at z = 0
    return data.centerU * rot.sin;
}

/** faces almost perpendicular to the screen are skipped */
const MIN_VISIBLE = 1e-3;

/**
 * Draws a convex prism. Thanks to convexity we do not have to sort
 * faces: a face is either turned towards the viewer and fully
 * visible, or turned away and hidden ("back-face culling").
 */
function drawPrism(
    ctx: CanvasRenderingContext2D,
    rot: ViewRotation,
    data: PrismData,
    color: string,
    fade: Fade = null
): void {
    const d = data.prism.halfDepth;

    // side faces - one per profile edge, extruded along z
    for (const f of data.faces) {
        if (faceTowardsViewer(rot, f.nu, 0) < MIN_VISIBLE) {
            continue;
        }
        ctx.beginPath();
        ctx.moveTo(projectX(rot, f.au, -d), f.ay);
        ctx.lineTo(projectX(rot, f.bu, -d), f.by);
        ctx.lineTo(projectX(rot, f.bu, d), f.by);
        ctx.lineTo(projectX(rot, f.au, d), f.ay);
        ctx.closePath();
        fillShaded(ctx, color, faceBrightness(rot, f.nu, f.ny, 0), fade);
    }

    // caps - the logo outline itself, on both sides of the prism
    drawPrismCap(ctx, rot, data, color, fade, d);
    drawPrismCap(ctx, rot, data, color, fade, -d);
}

function drawPrismCap(
    ctx: CanvasRenderingContext2D,
    rot: ViewRotation,
    data: PrismData,
    color: string,
    fade: Fade,
    z: number
): void {
    const nz = Math.sign(z);
    if (faceTowardsViewer(rot, 0, nz) < MIN_VISIBLE) {
        return;
    }
    const pts = data.prism.profile;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
        const x = projectX(rot, pts[i][0], z);
        if (i === 0) {
            ctx.moveTo(x, pts[i][1]);
        } else {
            ctx.lineTo(x, pts[i][1]);
        }
    }
    ctx.closePath();
    fillShaded(ctx, color, faceBrightness(rot, 0, 0, nz), fade);
}

/**
 * The glass gradient is in periscope (logo) coordinates, so it never
 * changes - one per canvas context is enough.
 */
const glassGradients = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();

function glassGradient(
    ctx: CanvasRenderingContext2D,
    style: GameStyle
): CanvasGradient {
    let g = glassGradients.get(ctx);
    if (!g) {
        g = ctx.createLinearGradient(0, LENS_GLASS.y0, 0, LENS_GLASS.y1);
        g.addColorStop(0, style.periscopeGlass);
        g.addColorStop(1, style.periscope);
        glassGradients.set(ctx, g);
    }
    return g;
}

/** glass is visible only when the lens front face is turned to us */
function drawLensGlass(
    ctx: CanvasRenderingContext2D,
    rot: ViewRotation,
    style: GameStyle
): void {
    const front = PERISCOPE_LENS.profile[1][0];
    if (faceTowardsViewer(rot, 1, 0) < MIN_VISIBLE) {
        return;
    }
    const { y0, y1, halfDepth } = LENS_GLASS;
    const left = projectX(rot, front, halfDepth);
    const right = projectX(rot, front, -halfDepth);
    ctx.fillStyle = glassGradient(ctx, style);
    ctx.fillRect(left, y0, right - left, y1 - y0);
    // a small reflection makes the glass look glossy
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillRect(left + (right - left) * 0.2, y0 + 4, (right - left) * 0.2, 6);
}

function periscopeY(state: GameState): number {
    const p = state.periscope;
    // ease-out: fast at the beginning, slow at the end
    const lift = 1 - Math.pow(1 - p.lift, 3);
    const floatY = p.floatY ?? surfaceY(state, p.x);
    // smoothstep - the dip starts and ends gently
    const dip = p.dip * p.dip * (3 - 2 * p.dip);
    return (
        floatY + (1 - lift) * PERISCOPE_SINK_DEPTH + dip * PERISCOPE_DIP_DEPTH
    );
}

interface PeriscopeBody {
    data: PrismData;
    color: 'periscope' | 'periscopeAccent';
    glass: boolean;
    /** depth in the current frame (for sorting) */
    depth: number;
}

/** bodies of the periscope, prepared once and reused in every frame */
const PERISCOPE_BODIES: Array<PeriscopeBody> = [
    {
        data: preparePrism(PERISCOPE_TUBE),
        color: 'periscope',
        glass: false,
        depth: 0,
    },
    {
        data: preparePrism(PERISCOPE_HEAD),
        color: 'periscopeAccent',
        glass: false,
        depth: 0,
    },
    {
        data: preparePrism(PERISCOPE_LENS),
        color: 'periscope',
        glass: true,
        depth: 0,
    },
];

const farthestFirst = (a: PeriscopeBody, b: PeriscopeBody) => a.depth - b.depth;

/** reused in every frame instead of creating new objects */
const periscopeRotation: ViewRotation = { cos: 1, sin: 0 };
const underwaterFade = { from: 0, to: 0 };

/**
 * Draws the periscope. Normally (painter's algorithm) farther bodies
 * go first and nearer ones cover them; when the periscope looks away
 * from us, the lens is behind the head and the order flips.
 *
 * With `behind = true` it is the underwater part: the bodies fade out
 * with depth and the glass is skipped.
 */
function drawPeriscope(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    style: GameStyle,
    behind: boolean = false
): void {
    const p = state.periscope;
    const rot = periscopeRotation;
    rot.cos = Math.cos(p.heading);
    rot.sin = Math.sin(p.heading);
    const y = periscopeY(state);
    ctx.save();
    ctx.translate(p.x, y);
    ctx.scale(PERISCOPE_SCALE, PERISCOPE_SCALE);
    ctx.translate(0, -PERISCOPE_ANCHOR_Y);
    // under water the periscope fades with depth - the fading starts at
    // the real water surface at the periscope axis (converted to logo units)
    let fade: Fade = null;
    if (behind) {
        fade = underwaterFade;
        fade.from =
            PERISCOPE_ANCHOR_Y + (surfaceY(state, p.x) - y) / PERISCOPE_SCALE;
        fade.to = fade.from + UNDERWATER_FADE_DEPTH;
    }
    for (const b of PERISCOPE_BODIES) {
        b.depth = prismDepth(rot, b.data);
    }
    // in place - sorting 3 items costs nothing, a new array would
    PERISCOPE_BODIES.sort(farthestFirst);
    for (const b of PERISCOPE_BODIES) {
        // (under water the glass is skipped - it would not fade,
        // and it is under water only while the periscope emerges)
        drawPrism(ctx, rot, b.data, style[b.color], fade);
        if (b.glass && !behind) {
            drawLensGlass(ctx, rot, style);
        }
    }
    ctx.restore();
}

const SIGHT_LINE_DASH = [4, 5];

/**
 * A dashed "line of sight" from the lens to the spotted word - only
 * for the word the user points at (it answers the user's action).
 */
function drawSightLine(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    style: GameStyle
): void {
    const p = state.periscope;
    if (!p.spotted || p.spotted !== state.hovered) {
        return;
    }
    const word = state.words.find((w) => w.text === p.spotted);
    // only when the periscope is up and looks towards the word
    const facing = periscopeFacing(p);
    if (!word || p.lift < 1 || Math.abs(facing) < 0.9) {
        return;
    }
    const [lensU, lensV] = PERISCOPE_LENS_CENTER;
    const lensX = p.x + facing * lensU * PERISCOPE_SCALE;
    const lensY =
        periscopeY(state) + (lensV - PERISCOPE_ANCHOR_Y) * PERISCOPE_SCALE;
    const layout = wordLayouts.get(word);
    if (!layout) {
        return;
    }
    const targetY =
        wordBaselineY(state, word, layout.pose, 0) - WORD_FONT_SIZE / 2;

    ctx.save();
    ctx.strokeStyle = style.periscopeAccent;
    ctx.globalAlpha = 0.5 * wordVisibility(word);
    ctx.lineWidth = 1.5;
    ctx.setLineDash(SIGHT_LINE_DASH);
    // moving the dash offset in time makes the line "flow"
    ctx.lineDashOffset = -state.waveTime * 20;
    ctx.beginPath();
    ctx.moveTo(lensX, lensY);
    ctx.lineTo(word.x - Math.sign(word.x - p.x) * (word.width / 2), targetY);
    ctx.stroke();
    ctx.restore();
}

/**
 * Draw the whole scene. Canvas is "immediate mode" - nothing is
 * remembered between frames, so we always repaint everything.
 */
export function draw(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    style: GameStyle
): void {
    // transformation set by the caller (scaling to device pixels)
    const base = ctx.getTransform();
    layoutWords(state);
    sampleSurface(state);

    // The sky and the sea are a static CSS background of the canvas.
    // The canvas only has to paint the sky between the bottom of the CSS
    // sky and the wavy surface - a narrow strip instead of the whole area
    // (on phones, every pixel painted per frame counts).
    ctx.clearRect(0, 0, state.width, state.height);
    // (the strip starts a bit higher - its anti-aliased top edge must lie
    // over the CSS sky, not on the CSS sky/sea boundary, where it would
    // leave a faint line)
    const cssSky = Math.min(state.height * CSS_SKY_RATIO, surfaceTop) - 2;
    traceSky(ctx, cssSky);
    ctx.fillStyle = style.sky;
    ctx.fill();

    // Above water: everything is clipped to the area above the surface -
    // lower parts of the words and the periscope disappear "under water".
    // (Clipping is cheaper than painting the whole scene and erasing the
    // sea from it.) Back to front: the periscope sails behind the words.
    ctx.save();
    traceSky(ctx, 0);
    ctx.clip();
    drawPeriscope(ctx, state, style);
    drawWords(ctx, state, style, base, 1, true);
    ctx.restore();

    // Under water: the same, clipped to the sea and semi-transparent,
    // so it looks like seen through the water. Faces of one body do not
    // overlap (it is convex), so with opacity nothing shines through
    // except where bodies overlap (only while the periscope emerges).
    ctx.save();
    traceSea(ctx, state);
    ctx.clip();
    ctx.globalAlpha = UNDERWATER_OPACITY;
    drawPeriscope(ctx, state, style, true);
    drawWords(ctx, state, style, base, UNDERWATER_OPACITY, false);
    ctx.restore();

    // the sight line goes over everything
    drawSightLine(ctx, state, style);
}
