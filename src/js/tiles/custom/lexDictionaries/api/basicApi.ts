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

import { Dict, HTTP, List, pipe } from 'cnc-tskit';
import { Observable, of as rxOf } from 'rxjs';
import { IApiServices } from '../../../../appServices.js';
import { ajax$ } from '../../../../page/ajax.js';
import { SourceDetails, HTTPHeaders } from '../../../../types.js';
import { Backlink } from '../../../../page/tile.js';
import { IDataStreaming } from '../../../../page/streaming.js';
import { LexDictApi } from './types.js';
import { PoS, Source } from '../../lexCommon/types/enums.js';
import { QueryMatch } from '../../../../query/index.js';
import { getCurrentVariant } from '../../lexCommon/types/dictionary.js';
import { getSourceDetails } from '../../lexCommon/sources.js';

export interface PSJCDataStructure {
    entries: Array<string>;
    queries: Array<string>;
}

export interface SSJCDataStructure {
    entries: Array<{
        sti: number;
        payload: string;
    }>;
    queries: Array<string>;
}

export interface SSCDataStructure {
    entries: Array<{
        id: string;
        payload: string;
    }>;
}

/**
 * Arguments for dictionaries searched by a word (SSJC, PSJC)
 */
export interface UjcQueryArgs {
    q: string | Array<string>;
}

/**
 * Arguments for dictionaries accessed directly by entry IDs (SSC)
 */
export interface UjcIdArgs {
    id: Array<string>;
}

abstract class UjcBasicApi<T, A extends {} = UjcQueryArgs>
    implements LexDictApi<A, T>
{
    protected abstract readonly source: Source;

    protected readonly apiURL: string;

    private readonly customHeaders: HTTPHeaders;

    protected readonly apiServices: IApiServices;

    constructor(apiURL: string, apiServices: IApiServices) {
        this.apiURL = apiURL;
        this.customHeaders = apiServices.getApiHeaders(apiURL) || {};
        this.apiServices = apiServices;
    }

    private prepareArgs(queryArgs: { [k: string]: any }): string {
        return pipe(
            {
                ...queryArgs,
            },
            Dict.toEntries(),
            List.filter(([k, v]) => v !== undefined),
            List.flatMap(([k, v]) =>
                List.map(
                    (item) => `${k}=${encodeURIComponent(item)}`,
                    // an empty array still produces an empty value (= no query)
                    Array.isArray(v) ? (v.length > 0 ? v : ['']) : [v]
                )
            ),
            (x) => x.join('&')
        );
    }

    call(
        streaming: IDataStreaming | null,
        tileId: number,
        queryIdx: number,
        queryArgs: A
    ): Observable<T> {
        return streaming
            ? streaming.registerTileRequest<T>({
                  tileId,
                  queryIdx,
                  method: HTTP.Method.GET,
                  url: this.apiURL + '?' + this.prepareArgs(queryArgs),
                  body: {},
                  contentType: 'application/json',
              })
            : ajax$<T>(HTTP.Method.GET, this.apiURL, queryArgs);
    }

    getBacklink(queryId: number, subqueryId?: number): Backlink | null {
        return null;
    }

    getSourceDescription(
        streaming: IDataStreaming,
        tileId: number,
        lang: string,
        corpname: string
    ): Observable<SourceDetails> {
        return rxOf(getSourceDetails(this.apiServices, tileId, this.source));
    }

    getBacklinkURL(term: string): URL {
        throw new Error('Method not implemented.');
    }

    abstract getArgsFromQueryMatch(queryMatch: QueryMatch): A;
}

/**
 * Older dictionaries (SSJC, PSJC) list verbs also in their archaic
 * infinitive form ending with "-ti" (e.g. "dělati" next to "dělat").
 * For a verb ending with "-t" (optionally followed by a reflexive
 * "se"/"si"), both variants are sent as multiple
 * "q" values and the backend merges the results.
 */
abstract class UjcVerbVariantsApi<T> extends UjcBasicApi<T> {
    getArgsFromQueryMatch(queryMatch: QueryMatch): UjcQueryArgs {
        const variant = getCurrentVariant(queryMatch);
        const lemma = variant
            ? variant.key.lemma
            : queryMatch.lemma || queryMatch.word;
        const isVerb = variant
            ? variant.key.pos === PoS.VERB
            : queryMatch.pos?.[0]?.value === PoS.VERB;
        if (isVerb && lemma) {
            // e.g. "dělat" -> "dělati", "hýbat se" -> "hýbati se"
            const srch = /^(.*t)(\s+s[ei])?$/.exec(lemma);
            if (srch) {
                return { q: [lemma, `${srch[1]}i${srch[2] || ''}`] };
            }
        }
        return { q: lemma };
    }
}

export class UjcPSJCApi extends UjcVerbVariantsApi<PSJCDataStructure> {
    protected readonly source = Source.PSJC;

    getBacklinkURL(term: string): URL {
        const backlinkUrl = new URL('https://psjc.ujc.cas.cz/search.php');
        backlinkUrl.searchParams.set('hledej', 'Hledej');
        backlinkUrl.searchParams.set('heslo', term);
        backlinkUrl.searchParams.set('where', 'hesla');
        backlinkUrl.searchParams.set('zobraz_ps', 'ps');
        backlinkUrl.searchParams.set('not_initial', '1');
        return backlinkUrl;
    }
}

export class UjcSSJCApi extends UjcVerbVariantsApi<SSJCDataStructure> {
    protected readonly source = Source.SSJC;

    getBacklinkURL(term: string): URL {
        const backlinkUrl = new URL('https://ssjc.ujc.cas.cz/search.php');
        backlinkUrl.searchParams.set('hledej', 'Hledat');
        backlinkUrl.searchParams.set('heslo', term);
        backlinkUrl.searchParams.set('where', 'hesla');
        backlinkUrl.searchParams.set('hsubstr', 'no');
        return backlinkUrl;
    }
}

export class UjcSSCApi extends UjcBasicApi<SSCDataStructure, UjcIdArgs> {
    protected readonly source = Source.SSC;

    getBacklinkURL(term: string): URL {
        return null;
    }

    getArgsFromQueryMatch(queryMatch: QueryMatch): UjcIdArgs {
        const variant = getCurrentVariant(queryMatch);
        if (variant) {
            return {
                id: pipe(
                    variant.sources[Source.SSC] || [],
                    List.map((v) => v.id),
                    List.unique((v) => v)
                ),
            };
        } else {
            return { id: [] };
        }
    }
}
