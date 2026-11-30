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

import { ViewUtils, useModel } from 'kombo';
import * as React from 'react';
import {
    CoreTileComponentProps,
    TileComponent,
} from '../../../../page/tile.js';
import { GlobalComponents } from '../../../../views/common/index.js';
import { LexCommonModel } from '../model.js';
import * as S from './styles.js';
import {
    createState,
    GameState,
    resize,
    setVocabulary,
    step,
    wordAt,
} from './simulation.js';
import { HTTPAction } from '../../../../page/actions.js';
import {
    createGameStyle,
    createMeasure,
    draw,
    seaBackgroundCSS,
} from './render.js';
import { Theme } from '../../../../page/theme.js';
import { createQualityWatch, QUALITY_LEVELS } from './quality.js';

/** max. simulation step in seconds */
const MAX_DT = 0.1;

/** how often (ms) the debug panel is updated */
const DEBUG_PERIOD = 500;

/**
 * Frame statistics for the debug panel (shown with #debug in the URL),
 * collected over DEBUG_PERIOD.
 */
interface DebugStats {
    since: number;
    /** requestAnimationFrame callbacks (= display refreshes we got) */
    callbacks: number;
    /** frames actually computed and drawn */
    frames: number;
    workSum: number;
    workMax: number;
    intervalMax: number;
}

function resetDebugStats(s: DebugStats, now: number): void {
    s.since = now;
    s.callbacks = 0;
    s.frames = 0;
    s.workSum = 0;
    s.workMax = 0;
    s.intervalMax = 0;
}

export function init(
    ut: ViewUtils<GlobalComponents>,
    theme: Theme,
    model: LexCommonModel
): TileComponent {
    const globalComponents = ut.getComponents();
    const style = createGameStyle(theme);

    const wordUrl = (word: string) =>
        ut.createActionUrl(`${HTTPAction.SEARCH}${encodeURIComponent(word)}`);

    // -------------------- <SlovoskopGame /> -------------------------------------------

    const SlovoskopGame: React.FC<{ words: Array<string> }> = ({ words }) => {
        const canvasRef = React.useRef<HTMLCanvasElement>(null);
        // the game state must outlive re-renders and be reachable from
        // both effects below - a ref is a box React keeps between renders
        // without re-rendering when its content changes
        const gameRef = React.useRef<GameState | null>(null);
        const debugRef = React.useRef<HTMLPreElement>(null);
        // decided on the client only (SSR has no location), see the effect
        const [debug, setDebug] = React.useState(false);
        React.useEffect(() => {
            setDebug(window.location.hash === '#debug');
        }, []);

        // canvas is touched only on the client side (useEffect does not run during SSR)
        React.useEffect(() => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            if (!ctx) {
                return;
            }
            const rect = canvas.getBoundingClientRect();
            // game state lives outside of React - changing it must not
            // trigger re-render, we repaint the canvas ourselves
            // (`words` from the first render; later changes are handled
            // by the effect below, this one must not run again)
            const game = createState(rect.width, rect.height, words);
            gameRef.current = game;
            const measure = createMeasure(ctx, style);

            // lowers the quality when the device cannot keep up
            const quality = createQualityWatch();

            // canvas has two sizes: CSS size (how big it looks) and bitmap
            // size (how many pixels it has); on HiDPI screens we need more
            // pixels to keep it sharp, then we scale drawing back to CSS px
            const resizeCanvas = (): boolean => {
                const dpr = Math.min(
                    window.devicePixelRatio || 1,
                    quality.level().maxDpr
                );
                const { width, height } = canvas.getBoundingClientRect();
                const bitmapWidth = Math.round(width * dpr);
                const bitmapHeight = Math.round(height * dpr);
                resize(game, width, height);
                // setting the bitmap size clears the canvas (even to the same
                // value), so we do it only when something really changed
                if (
                    canvas.width === bitmapWidth &&
                    canvas.height === bitmapHeight
                ) {
                    return false;
                }
                canvas.width = bitmapWidth;
                canvas.height = bitmapHeight;
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                return true;
            };
            // the cleared canvas must be painted again right away - until
            // the next frame, the bare CSS background would flash through
            const resizeAndRedraw = () => {
                if (resizeCanvas() && frameId !== null) {
                    draw(ctx, game, style);
                }
            };
            resizeCanvas();
            const resizeObserver = new ResizeObserver(resizeAndRedraw);
            resizeObserver.observe(canvas);

            // pointer events cover mouse, touch and pen at once; we only
            // store the position, the simulation decides what it means
            const toCanvasCoords = (e: PointerEvent | MouseEvent) => {
                const r = canvas.getBoundingClientRect();
                return { x: e.clientX - r.left, y: e.clientY - r.top };
            };
            const onPointerMove = (e: PointerEvent) => {
                game.pointer = toCanvasCoords(e);
            };
            const onPointerLeave = () => {
                game.pointer = null;
            };
            const onClick = (e: MouseEvent) => {
                // hit test right here - on touch devices there is no hover
                // before the tap, so `game.hovered` may not be set yet
                const { x, y } = toCanvasCoords(e);
                const word = wordAt(game, x, y);
                if (word) {
                    window.location.href = wordUrl(word.text);
                }
            };
            canvas.addEventListener('pointermove', onPointerMove);
            canvas.addEventListener('pointerdown', onPointerMove);
            canvas.addEventListener('pointerleave', onPointerLeave);
            canvas.addEventListener('click', onClick);

            // users who set "reduce motion" in their OS get a calm sea;
            // the setting can change while the page is open
            const reducedMotion = window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            );
            const onReducedMotionChange = () => {
                game.calm = reducedMotion.matches;
            };
            onReducedMotionChange();
            reducedMotion.addEventListener('change', onReducedMotionChange);

            // game loop - browser calls `frame` before each repaint
            // (typically 60x per second) with a high resolution timestamp
            let frameId: number | null = null;
            let lastTime: number | null = null;
            const stats: DebugStats = {
                since: 0,
                callbacks: 0,
                frames: 0,
                workSum: 0,
                workMax: 0,
                intervalMax: 0,
            };
            const showDebug = (now: number) => {
                const panel = debugRef.current;
                if (!panel) {
                    return;
                }
                if (stats.since === 0) {
                    resetDebugStats(stats, now);
                    return;
                }
                const secs = (now - stats.since) / 1000;
                if (secs * 1000 < DEBUG_PERIOD) {
                    return;
                }
                const level = quality.level();
                panel.textContent = [
                    `fps ${(stats.frames / secs).toFixed(0)}` +
                        ` (display ${(stats.callbacks / secs).toFixed(0)} Hz)`,
                    `work avg ${(stats.workSum / Math.max(1, stats.frames)).toFixed(1)}` +
                        ` max ${stats.workMax.toFixed(1)} ms`,
                    `max gap ${stats.intervalMax.toFixed(0)} ms`,
                    `quality ${quality.levelIndex()}/${QUALITY_LEVELS.length - 1}` +
                        ` (dpr ${level.maxDpr}, ${level.maxFps} fps)`,
                    `canvas ${canvas.width}x${canvas.height}` +
                        ` (device dpr ${window.devicePixelRatio})`,
                ].join('\n');
                resetDebugStats(stats, now);
            };
            const frame = (time: number) => {
                frameId = requestAnimationFrame(frame);
                stats.callbacks++;
                showDebug(time);
                // skip frames coming too early (high refresh rate displays);
                // a small tolerance, because frame times are never exact
                const maxFps = quality.level().maxFps;
                if (lastTime !== null && time - lastTime < 1000 / maxFps - 2) {
                    return;
                }
                const interval = lastTime === null ? null : time - lastTime;
                // dt = seconds since last frame; capped, so after switching
                // back to the tab the game does not jump far ahead
                const dt =
                    lastTime === null
                        ? 0
                        : Math.min((time - lastTime) / 1000, MAX_DT);
                lastTime = time;
                const workStart = performance.now();
                step(game, dt, measure);
                draw(ctx, game, style);
                const work = performance.now() - workStart;
                stats.frames++;
                stats.workSum += work;
                stats.workMax = Math.max(stats.workMax, work);
                if (interval !== null) {
                    stats.intervalMax = Math.max(stats.intervalMax, interval);
                }
                // the first frame after a pause has no interval to judge
                if (interval !== null && quality.frame(interval, work)) {
                    resizeAndRedraw();
                }
                const cursor = game.hovered ? 'pointer' : 'default';
                if (canvas.style.cursor !== cursor) {
                    canvas.style.cursor = cursor;
                }
            };

            // the loop runs only when the canvas is visible and the font
            // is ready (browsers already pause requestAnimationFrame in
            // background tabs, but not for a canvas scrolled out of view)
            let isVisible = false;
            let fontReady = false;
            let disposed = false;
            const updateLoop = () => {
                const shouldRun = isVisible && fontReady && !disposed;
                if (shouldRun && frameId === null) {
                    lastTime = null; // do not count the paused time
                    stats.since = 0;
                    quality.restart();
                    frameId = requestAnimationFrame(frame);
                } else if (!shouldRun && frameId !== null) {
                    cancelAnimationFrame(frameId);
                    frameId = null;
                }
            };
            const intersectionObserver = new IntersectionObserver((entries) => {
                isVisible = entries.some((e) => e.isIntersecting);
                updateLoop();
            });
            intersectionObserver.observe(canvas);

            // web fonts load lazily - measuring text with a fallback font
            // would place letters of words at wrong positions
            document.fonts
                .load(style.font)
                .catch(() => undefined) // a missing font is not fatal
                .then(() => {
                    fontReady = true;
                    updateLoop();
                });

            // cleanup on unmount - otherwise the loop would run forever
            return () => {
                disposed = true;
                updateLoop();
                gameRef.current = null;
                resizeObserver.disconnect();
                intersectionObserver.disconnect();
                reducedMotion.removeEventListener(
                    'change',
                    onReducedMotionChange
                );
                canvas.removeEventListener('pointermove', onPointerMove);
                canvas.removeEventListener('pointerdown', onPointerMove);
                canvas.removeEventListener('pointerleave', onPointerLeave);
                canvas.removeEventListener('click', onClick);
            };
        }, []);

        // new words from the model are passed to the running game - the
        // loop, observers and the periscope keep going, only the
        // vocabulary changes (unlike the effect above, this one runs
        // whenever `words` change)
        React.useEffect(() => {
            if (gameRef.current) {
                setVocabulary(gameRef.current, words);
            }
        }, [words]);

        return (
            <S.Game>
                {/* canvas is only a picture for screen readers and keyboard
                    users, so we offer the same words as ordinary links */}
                <S.GameCanvas
                    ref={canvasRef}
                    style={{ background: seaBackgroundCSS(style) }}
                    role="img"
                    aria-label={ut.translate('lex_common__easter_egg_aria')}
                />
                {debug ? <S.DebugPanel ref={debugRef} aria-hidden /> : null}
                <S.VisuallyHidden>
                    <p>{ut.translate('lex_common__easter_egg_links')}</p>
                    <ul>
                        {words.map((w) => (
                            <li key={w}>
                                <a href={wordUrl(w)}>{w}</a>
                            </li>
                        ))}
                    </ul>
                </S.VisuallyHidden>
            </S.Game>
        );
    };

    // -------------------- <LexCommonTileView /> ---------------------------------------

    const LexCommonTileView: React.FC<CoreTileComponentProps> = (props) => {
        const state = useModel(model);

        if (!state.easterEgg) {
            return null;
        }

        return (
            <globalComponents.TileWrapper
                tileId={props.tileId}
                isBusy={false}
                hasData={true}
                supportsTileReload={props.supportsReloadOnError}
                isSubtileContainer={props.isSubtileContainer}
                issueReportingUrl={props.issueReportingUrl}
            >
                <SlovoskopGame words={state.easterEggWords} />
            </globalComponents.TileWrapper>
        );
    };

    return LexCommonTileView;
}
