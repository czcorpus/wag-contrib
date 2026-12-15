/*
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

import { Observable, Subscription } from 'rxjs';
import { Source } from './types/enums.js';
import { isLexDone, LexResponse } from './api.js';

export interface LexStreamHandlers {
    /**
     * Sources the tile uses, responses of other sources are ignored
     */
    sources: Array<Source>;

    /**
     * Handles a data or error response of the used sources,
     * returns true if the response is used by the tile
     */
    onResponse: (resp: LexResponse) => boolean;

    /**
     * If true, the source is finished by its first used response,
     * there is no need to wait for the rest of its responses
     */
    firstResponseOnly?: boolean;

    /**
     * Called once, when all the used sources are finished
     * (or the stream ends), hasData is true if any response was used
     */
    onDone: (hasData: boolean) => void;

    onError: (err: Error) => void;
}

/**
 * consumeLexStream processes lex API responses (read from the lex common tile)
 * for the sources used by a tile. The tile is done as soon as all its sources
 * are done, so it does not wait for slower sources it does not display.
 */
export function consumeLexStream(
    stream: Observable<LexResponse | null>,
    handlers: LexStreamHandlers
): Subscription {
    const pending = new Set<Source>(handlers.sources);
    let hasData = false;
    let finished = false;

    const finish = () => {
        if (!finished) {
            finished = true;
            handlers.onDone(hasData);
        }
    };

    return stream.subscribe({
        next: (resp) => {
            if (finished) {
                return;
            }
            if (resp === null) {
                // end of the stream
                pending.clear();
            } else if (pending.has(resp.source)) {
                if (isLexDone(resp)) {
                    pending.delete(resp.source);
                } else if (handlers.onResponse(resp)) {
                    hasData = true;
                    if (handlers.firstResponseOnly) {
                        pending.delete(resp.source);
                    }
                }
            }
            if (pending.size === 0) {
                finish();
            }
        },
        error: (err) => {
            if (!finished) {
                finished = true;
                handlers.onError(err);
            }
        },
        complete: finish,
    });
}
