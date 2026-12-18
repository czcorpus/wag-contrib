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

import { Dict, HTTP, List, pipe, tuple } from 'cnc-tskit';
import { EMPTY, Observable } from 'rxjs';
import { IApiServices } from '../../../appServices.js';
import { ajax$ } from '../../../page/ajax.js';
import { DataApi, HTTPHeaders } from '../../../types.js';
import { IDataStreaming } from '../../../page/streaming.js';
import { ASSCData, ASSCHtmlData } from './types/assc.js';
import { IJPData as IJPData } from './types/ijp.js';
import { Source, Type } from './types/enums.js';
import { SSCData } from './types/ssc.js';
import { SSJCData } from './types/ssjc.js';
import { findVariantSource, LexID, LexItem } from './types/dictionary.js';

/**
 * Data of the lex API responses by source. This is the registry of sources
 * provided by the lex API, a new source is added here and to `lexSourceIds`,
 * tiles then decide whether they display its data.
 */
export interface LexSourceData {
    [Source.ASSC]: ASSCData | ASSCHtmlData;
    [Source.IJP]: IJPData;
    [Source.SSC]: SSCData;
    [Source.SSJC]: SSJCData;
}

export type LexSource = keyof LexSourceData;

const uniqueIds = (ids: Array<string>): Array<string> =>
    List.reduce((acc, curr) => List.addUnique(curr, acc), [], ids);

/**
 * IDs of source items requested from the lex API (`<source>_id` arguments)
 */
const lexSourceIds: {
    [S in LexSource]: (items: Array<LexID>) => Array<string>;
} = {
    [Source.ASSC]: (items) => List.map((v) => v.id, items),
    // invalid IJP IDs are requested too, lex API returns the referred entry
    [Source.IJP]: (items) =>
        pipe(
            items,
            List.map((v) => v.id),
            List.filter((id) => !!id)
        ),
    // SSC item may be requested together with its parent
    [Source.SSC]: (items) => List.map((v) => getIdWithParent(v), items),
    [Source.SSJC]: (items) => List.map((v) => v.id, items),
};

export const LEX_SOURCES = Dict.keys(lexSourceIds) as Array<LexSource>;

export type LexArgs = { [S in LexSource]?: Array<string> };

export function isEmptyArgs(args: LexArgs): boolean {
    return List.every((source) => List.empty(args[source] || []), LEX_SOURCES);
}

export function isLexSource(v: string): v is LexSource {
    return v in lexSourceIds;
}

/**
 * Requested lex API source, an array means a group of sources in priority
 * order, only the first one available for the variant is requested
 * (e.g. the meaning tile displays only the source with the highest priority)
 */
export type LexSourceRequest = LexSource | Array<LexSource>;

/**
 * flattenSourceRequests returns all sources the requests can use
 */
export function flattenSourceRequests(
    requests: Array<LexSourceRequest>
): Array<LexSource> {
    return List.flatMap((v) => (Array.isArray(v) ? v : [v]), requests);
}

/**
 * lexArgsFromVariant creates lex API arguments for the requested sources
 * available for the variant, a group of sources may use entries borrowed
 * from the lender variants (see findVariantSource)
 */
export function lexArgsFromVariant(
    variant: LexItem | null,
    lenders: Array<LexItem>,
    requests: Array<LexSourceRequest>
): LexArgs {
    if (!variant) {
        return {};
    }
    return pipe(
        requests,
        List.map((req) =>
            Array.isArray(req)
                ? findVariantSource(
                      variant,
                      lenders,
                      List.filter(isLexSource, req)
                  )
                : findVariantSource(
                      variant,
                      [],
                      List.filter(isLexSource, [req])
                  )
        ),
        List.filter((v) => v !== null),
        List.map(({ source, variant }) =>
            tuple(
                source as LexSource,
                uniqueIds(
                    lexSourceIds[source as LexSource](variant.sources[source])
                )
            )
        ),
        Dict.fromEntries()
    );
}

export interface LexResponse<
    T =
        | SSCData
        | SSJCData
        | IJPData
        | ASSCData
        | ASSCHtmlData
        | 'done'
        | string,
> {
    source: Source;
    type: string;
    id: string;
    data: T;
    statusCode: number;
}

/**
 * isLexDone tests the response marking the end of responses of its source
 */
export function isLexDone(v: LexResponse): v is LexResponse<'done'> {
    return !!v && v.statusCode === 200 && v.data === 'done';
}

/**
 * isLexError tests error response (of the source, if specified),
 * the error message is passed in data
 */
export function isLexError(
    v: LexResponse,
    source?: Source
): v is LexResponse<string> {
    return (
        !!v &&
        (source === undefined || v.source === source) &&
        v.statusCode >= 400 &&
        typeof v.data === 'string'
    );
}

/**
 * isLexData tests data response of the source
 */
export function isLexData<S extends LexSource>(
    v: LexResponse,
    source: S
): v is LexResponse<LexSourceData[S]> {
    return (
        !!v &&
        v.source === source &&
        v.statusCode < 400 &&
        !!v.data &&
        v.data !== 'done' &&
        typeof v.data !== 'string'
    );
}

export function isAsscData(v: LexResponse): v is LexResponse<ASSCData> {
    return (
        isLexData(v, Source.ASSC) &&
        v.type === Type.ASSCRaw &&
        Array.isArray(v.data)
    );
}

export function isAsscHtml(v: LexResponse): v is LexResponse<ASSCHtmlData> {
    return (
        isLexData(v, Source.ASSC) &&
        v.type === Type.ASSCHTML &&
        Array.isArray(v.data)
    );
}

/**
 * getErrorMessage returns translated error message of the error response,
 * the source is referred by its name, so the messages are common to all sources
 */
export function getErrorMessage(
    lexResponse: LexResponse<string>,
    translate: (key: string, args?: { [key: string]: string }) => string
): string {
    const source = translate(`lex_common__source_${lexResponse.source}`);
    switch (lexResponse.statusCode) {
        case 503:
            return translate('lex_common__source_unavailable_{source}', {
                source,
            });
        case 404:
            return translate('lex_common__source_not_found_{source}_{id}', {
                source,
                id: lexResponse.id,
            });
        default:
            return translate('lex_common__source_failed_{source}', {
                source,
            });
    }
}

export function isValidIjpId(id: string): boolean {
    if (!id) {
        return false;
    }
    const valid = !id.startsWith('__');
    if (!valid) {
        console.warn('Ignoring IJP item', id);
    }
    return valid;
}

export function getValidIjpId(id: string): string {
    const parts = id.replace('__', '').split('_');
    return parts.length >= 3 ? parts.slice(2).join('_') : id;
}

export function getIdWithParent(lexId: LexID): string {
    return lexId.parentId ? `${lexId.id}~${lexId.parentId}` : lexId.id;
}

export class LexApi implements DataApi<LexArgs, LexResponse> {
    private readonly apiURL: string;

    private readonly customHeaders: HTTPHeaders;

    constructor(apiURL: string, apiServices: IApiServices) {
        this.apiURL = apiURL;
        this.customHeaders = apiServices.getApiHeaders(apiURL) || {};
    }

    private prepareArgs(key: string, values: string[]): string[] {
        return pipe(
            values,
            List.filter((v) => !!v),
            List.map((v) => `${key}=${encodeURIComponent(v)}`)
        );
    }

    call(
        streaming: IDataStreaming | null,
        tileId: number,
        queryIdx: number,
        queryArgs: LexArgs
    ): Observable<LexResponse> {
        const params = [
            ...List.flatMap(
                (source) =>
                    this.prepareArgs(`${source}_id`, queryArgs[source] || []),
                LEX_SOURCES
            ),
            this.prepareArgs('event', [`DataTile-${tileId}.${queryIdx}`]),
        ];
        const emptyArgs = isEmptyArgs(queryArgs);
        return streaming
            ? streaming.registerTileRequest<LexResponse>({
                  tileId,
                  queryIdx,
                  method: HTTP.Method.GET,
                  url: emptyArgs
                      ? ''
                      : this.apiURL + '/stream?' + params.join('&'),
                  body: {},
                  contentType: 'application/json',
                  isEventSource: !emptyArgs,
              })
            : emptyArgs
              ? EMPTY
              : ajax$<LexResponse>(
                    HTTP.Method.GET,
                    this.apiURL + '/stream?' + params.join('&'),
                    {}
                );
    }

    getWords(
        streaming: IDataStreaming,
        tileId: number,
        url: string
    ): Observable<Array<string>> {
        return streaming.registerTileRequest<Array<string>>({
            tileId,
            method: HTTP.Method.GET,
            url,
            // for GET, the data stream appends body entries to the URL
            body: { rnd: Math.random().toString(36).slice(2) },
            contentType: 'application/json',
            skipCache: true,
        });
    }
}
