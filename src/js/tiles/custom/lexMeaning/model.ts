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

import { IActionQueue, SEDispatcher } from 'kombo';
import { IAppServices } from '../../../appServices.js';
import { Backlink } from '../../../page/tile.js';
import { Actions } from './actions.js';
import { Dict, List } from 'cnc-tskit';
import { LemmatizationLevel, QueryMatch } from '../../../query/index.js';
import { IDataStreaming } from '../../../page/streaming.js';
import { HTMLBlock } from '../lexCommon/types/assc.js';
import {
    isAsscHtml,
    isLexData,
    isLexError,
    LexResponse,
    LexSourceData,
} from '../lexCommon/api.js';
import { consumeLexStream } from '../lexCommon/stream.js';
import { TileStatelessModel } from '../../../models/tiles/base.js';
import { IJPData } from '../lexCommon/types/ijp.js';
import { Source } from '../lexCommon/types/enums.js';
import { SSCData } from '../lexCommon/types/ssc.js';
import { SSJCData } from '../lexCommon/types/ssjc.js';
import {
    findVariantSource,
    getCurrentVariant,
    getLenderVariants,
    hasVariantSource,
} from '../lexCommon/types/dictionary.js';

/**
 * Data of the sources displayed by the meaning tile
 */
export interface MeaningSourceData {
    [Source.ASSC]: HTMLBlock[];
    [Source.IJP]: IJPData;
    [Source.SSC]: SSCData;
    [Source.SSJC]: SSJCData;
}

export type MeaningSource = keyof MeaningSourceData;

/**
 * Prepared response of a source and whether it contains displayable data,
 * null means the response is not used by the tile
 */
type PreparedResponse<S extends MeaningSource> = {
    response: LexResponse<MeaningSourceData[S]>;
    hasData: boolean;
} | null;

/**
 * Registry of sources displayed by the meaning tile, it prepares
 * data responses of each source for displaying
 */
const meaningResponses: {
    [S in MeaningSource]: (
        resp: LexResponse<LexSourceData[S]>
    ) => PreparedResponse<S>;
} = {
    // response contains whole ASSČ page, only the requested id
    // (and its parent, if it has one) is used
    [Source.ASSC]: (resp) =>
        isAsscHtml(resp) && List.size(resp.data) > 0
            ? {
                  response: {
                      ...resp,
                      data: filterASSCResultsByIDs(resp.id, resp.data),
                  },
                  hasData: true,
              }
            : null,
    [Source.IJP]: (resp) => ({
        response: resp,
        hasData:
            !List.empty(resp.data.examples || []) ||
            !List.empty(resp.data.notes || []),
    }),
    [Source.SSC]: (resp) => ({
        response: resp,
        hasData: !!resp.data.html_content,
    }),
    [Source.SSJC]: (resp) => ({
        response: resp,
        hasData: !!resp.data.html_content,
    }),
};

export const MEANING_SOURCES = Dict.keys(
    meaningResponses
) as Array<MeaningSource>;

function prepareResponse(resp: LexResponse): PreparedResponse<MeaningSource> {
    const source = resp.source as MeaningSource;
    if (!(source in meaningResponses) || !isLexData(resp, source)) {
        return null;
    }
    return (
        meaningResponses[source] as (
            resp: LexResponse
        ) => PreparedResponse<MeaningSource>
    )(resp);
}

export type MeaningData = {
    [S in MeaningSource]: Array<LexResponse<MeaningSourceData[S]>>;
};

export type MeaningErrors = {
    [S in MeaningSource]: Array<LexResponse<string>>;
};

export function emptyMeaningData(): MeaningData & MeaningErrors {
    return Dict.fromEntries(
        List.map((source) => [source, []], MEANING_SOURCES)
    ) as MeaningData & MeaningErrors;
}

function filterASSCResultsByIDs(id: string, data: HTMLBlock[]): HTMLBlock[] {
    const blockIdx = List.findIndex(
        (d) => List.some((x) => x.includes('hid-' + id), d.formattedVariants),
        data
    );

    if (blockIdx !== -1) {
        const mainItem = data[blockIdx];
        if (blockIdx > 0) {
            const parentItem = data[0];
            parentItem.nestedVariants = List.filter(
                (v) =>
                    List.findIndex(
                        (x) => x === v,
                        mainItem.formattedVariants
                    ) === -1,
                parentItem.nestedVariants
            );
            return [mainItem, parentItem];
        }
        return [mainItem];
    } else {
        return [];
    }
}

export interface LexMeaningModelState {
    isBusy: boolean;
    sourcePriority: Array<Source>;
    usedSource: Source;
    data: MeaningData;
    sourceErrors: MeaningErrors;
    error: string;
    backlink: Backlink;
    currQueryMatch: QueryMatch;
    availQueryMatches: Array<QueryMatch>;
}

export interface LexMeaningModelArgs {
    dispatcher: IActionQueue;
    initState: LexMeaningModelState;
    tileId: number;
    appServices: IAppServices;
    readDataFromTile: number | null;
    lemLevelSupport: Array<LemmatizationLevel>;
    multiWordSupport: boolean;
    dependentTiles: Array<number>;
}

export class LexMeaningModel extends TileStatelessModel<LexMeaningModelState> {
    constructor({
        dispatcher,
        initState,
        tileId,
        appServices,
        readDataFromTile,
        dependentTiles,
        lemLevelSupport,
        multiWordSupport,
    }: LexMeaningModelArgs) {
        super({
            dispatcher,
            initState,
            tileId,
            appServices,
            dependentTiles,
            lemLevelSupport,
            readDataFromTile,
            multiWordSupport,
        });

        this.addSearchActionHandler(
            (state, action) => {
                state.error = null;
                state.backlink = null;
                if (!!action.payload?.newQueryMatches) {
                    state.currQueryMatch = action.payload.newQueryMatches[0];
                }
                // set used source to first source with data based on priority,
                // the entries may be borrowed from other variant
                const variantSource = findVariantSource(
                    getCurrentVariant(state.currQueryMatch),
                    getLenderVariants(
                        state.currQueryMatch,
                        state.availQueryMatches
                    ),
                    state.sourcePriority
                );
                if (variantSource !== null) {
                    state.usedSource = variantSource.source;
                }
                state.data = Dict.map(() => [], state.data);
                state.sourceErrors = Dict.map(() => [], state.sourceErrors);
                state.isBusy = true;
            },
            (state, action, dispatch, ds) => {
                this.loadData(state, ds, dispatch);
            }
        );

        this.addActionSubtypeHandler(
            Actions.TileDataLoaded,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                state.isBusy = false;
                // if empty data for used source, get next not empty source based on priority
                if (List.empty(state.data[state.usedSource])) {
                    for (const source of state.sourcePriority) {
                        if (!List.empty(state.data[source])) {
                            state.usedSource = source;
                            break;
                        }
                    }
                }
                if (action.error) {
                    state.error = appServices.normalizeHttpApiError(
                        action.error
                    );
                }
            }
        );

        this.addActionSubtypeHandler(
            Actions.TilePartialDataLoaded,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                const resp = action.payload.response;
                const source = resp.source as MeaningSource;
                if (!(source in state.data)) {
                    return;
                }
                if (isLexError(resp)) {
                    state.sourceErrors[source].push(resp);
                } else {
                    (state.data[source] as Array<LexResponse>).push(resp);
                }
            }
        );
    }

    private loadData(
        state: LexMeaningModelState,
        streaming: IDataStreaming,
        dispatch: SEDispatcher
    ): void {
        const dispatchResponse = (response: LexResponse) => {
            dispatch<typeof Actions.TilePartialDataLoaded>({
                name: Actions.TilePartialDataLoaded.name,
                payload: {
                    tileId: this.tileId,
                    response,
                },
            });
        };

        consumeLexStream(
            streaming.registerTileRequest<LexResponse>({
                tileId: this.tileId,
                queryIdx: 0, // TODO
                otherTileId: this.readDataFromTile,
                otherTileQueryIdx: 0, // TODO
                contentType: 'application/json',
            }),
            {
                sources: List.filter(
                    (source) => source in state.data,
                    state.sourcePriority
                ),
                onResponse: (resp) => {
                    if (isLexError(resp)) {
                        dispatchResponse(resp);
                        return true;
                    }
                    const prepared = prepareResponse(resp);
                    if (prepared === null) {
                        return false;
                    }
                    dispatchResponse(prepared.response);
                    return prepared.hasData;
                },
                onDone: (hasData) => {
                    dispatch<typeof Actions.TileDataLoaded>({
                        name: Actions.TileDataLoaded.name,
                        payload: {
                            tileId: this.tileId,
                            isEmpty: !hasData,
                        },
                    });
                },
                onError: (error) => {
                    console.error(error);
                    dispatch<typeof Actions.TileDataLoaded>({
                        name: Actions.TileDataLoaded.name,
                        error,
                        payload: {
                            tileId: this.tileId,
                            isEmpty: true,
                        },
                    });
                },
            }
        );
    }
}

/**
 * isUsedSourceBorrowed tests whether the displayed entries belong to other
 * variant (borrowed entries, see findVariantSource), the variant itself
 * does not have the source
 */
export function isUsedSourceBorrowed(state: LexMeaningModelState): boolean {
    const variant = getCurrentVariant(state.currQueryMatch);
    return !!variant && !hasVariantSource(variant, state.usedSource);
}
