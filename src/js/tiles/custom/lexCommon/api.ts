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
import { LexID } from './types/dictionary.js';

export interface LexArgs {
    asscIds: string[];
    ijpIds: string[];
    sscIds: string[];
    ssjcIds: string[];
}

export function isEmptyArgs(args: LexArgs): boolean {
    return Dict.every((v) => List.empty(v), args);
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

export function isAsscData(v: LexResponse): v is LexResponse<ASSCData> {
    return (
        v &&
        v.source === Source.ASSC &&
        v.type === Type.ASSCRaw &&
        Array.isArray(v.data)
    );
}

export function isAsscHtml(v: LexResponse): v is LexResponse<ASSCHtmlData> {
    return (
        v &&
        v.source === Source.ASSC &&
        v.type === Type.ASSCHTML &&
        Array.isArray(v.data)
    );
}

export function isAsscDone(v: LexResponse): v is LexResponse<'done'> {
    return (
        v &&
        v.source === Source.ASSC &&
        v.statusCode === 200 &&
        v.data === 'done'
    );
}

export function isAsscError(v: LexResponse): v is LexResponse<string> {
    return (
        v &&
        v.source === Source.ASSC &&
        v.statusCode >= 400 &&
        typeof v.data === 'string' &&
        v.data !== 'done'
    );
}

export function isIjpData(v: LexResponse): v is LexResponse<IJPData> {
    return (
        v &&
        v.source === Source.IJP &&
        !!v.data &&
        v.data !== 'done' &&
        typeof v.data !== 'string'
    );
}

export function isIjpDone(v: LexResponse): v is LexResponse<'done'> {
    return (
        v &&
        v.source === Source.IJP &&
        v.statusCode === 200 &&
        v.data === 'done'
    );
}

export function isIjpError(v: LexResponse): v is LexResponse<string> {
    return (
        v &&
        v.source === Source.IJP &&
        v.statusCode >= 400 &&
        typeof v.data === 'string' &&
        v.data !== 'done'
    );
}

export function isSscData(v: LexResponse): v is LexResponse<SSCData> {
    return (
        v &&
        v.source === Source.SSC &&
        !!v.data &&
        v.data !== 'done' &&
        typeof v.data !== 'string'
    );
}

export function isSscDone(v: LexResponse): v is LexResponse<'done'> {
    return (
        v &&
        v.source === Source.SSC &&
        v.statusCode === 200 &&
        v.data === 'done'
    );
}

export function isSscError(v: LexResponse): v is LexResponse<string> {
    return (
        v &&
        v.source === Source.SSC &&
        v.statusCode >= 400 &&
        typeof v.data === 'string' &&
        v.data !== 'done'
    );
}

export function isSsjcData(v: LexResponse): v is LexResponse<SSJCData> {
    return (
        v &&
        v.source === Source.SSJC &&
        !!v.data &&
        v.data !== 'done' &&
        typeof v.data !== 'string'
    );
}

export function isSsjcDone(v: LexResponse): v is LexResponse<'done'> {
    return (
        v &&
        v.source === Source.SSJC &&
        v.statusCode === 200 &&
        v.data === 'done'
    );
}

export function isSsjcError(v: LexResponse): v is LexResponse<string> {
    return (
        v &&
        v.source === Source.SSJC &&
        v.statusCode >= 400 &&
        typeof v.data === 'string' &&
        v.data !== 'done'
    );
}

export function getErrorMessage(
    lexResponse: LexResponse<string>
): Array<string> {
    switch (lexResponse.statusCode) {
        case 503:
            return [`lex_common__${lexResponse.source}_unavailable`];
        case 404:
            return [
                `lex_common__${lexResponse.source}_not_found`,
                `: '${lexResponse.id}'`,
            ];
        default:
            return [`lex_common__${lexResponse.source}_failed`];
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
            ...this.prepareArgs('assc_id', queryArgs.asscIds),
            ...this.prepareArgs('ijp_id', queryArgs.ijpIds),
            ...this.prepareArgs('ssc_id', queryArgs.sscIds),
            ...this.prepareArgs('ssjc_id', queryArgs.ssjcIds),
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
