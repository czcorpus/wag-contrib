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
import { QueryMatch, LemmatizationLevel } from '../../../query/index.js';
import { Actions } from './actions.js';
import { TileStatelessModel } from '../../../models/tiles/base.js';

import { IDataStreaming } from '../../../page/streaming.js';
import { Dict, List } from 'cnc-tskit';
import { VariantData } from '../lexCommon/types/assc.js';
import { Source } from '../lexCommon/types/enums.js';
import { hasVariantSource, LexItem } from '../lexCommon/types/dictionary.js';
import {
    LexResponse,
    isAsscData,
    isLexData,
    isLexError,
} from '../lexCommon/api.js';
import { consumeLexStream } from '../lexCommon/stream.js';
import { IJPData } from '../lexCommon/types/ijp.js';
import { Actions as LexCommonActions } from '../lexCommon/actions.js';
import { TermFrequency } from '../../../api/vendor/mquery/termFrequency.js';

interface SourceData {
    [Source.ASSC]: LexResponse<VariantData[] | string> | null;
    [Source.IJP]: LexResponse<IJPData | string> | null;
}

export interface LexOverviewModelState {
    isBusy: boolean;
    availQueryMatches: Array<QueryMatch>;
    referenceCorpus: string;
    variants: Array<LexItem>;
    selectedVariantIdx: number;
    sourceData: SourceData;
    termFrequency: TermFrequency | null;
    error: string;
    backlink: Backlink;
    playingAudio: boolean;
}

export interface LexOverviewModelArgs {
    dispatcher: IActionQueue;
    initState: LexOverviewModelState;
    tileId: number;
    appServices: IAppServices;
    readDataFromTile: number | null;
    lemLevelSupport: Array<LemmatizationLevel>;
    multiWordSupport: boolean;
    dependentTiles: Array<number>;
}

export class LexOverviewModel extends TileStatelessModel<LexOverviewModelState> {
    constructor({
        dispatcher,
        initState,
        tileId,
        appServices,
        readDataFromTile,
        dependentTiles,
        lemLevelSupport,
        multiWordSupport,
    }: LexOverviewModelArgs) {
        super({
            dispatcher,
            initState,
            tileId,
            appServices,
            dependentTiles,
            lemLevelSupport,
            multiWordSupport,
            readDataFromTile,
        });

        this.addSearchActionHandler(
            (state, action) => {
                if (!!action.payload?.newQueryMatches) {
                    state.availQueryMatches = List.map(
                        (match) => ({
                            ...match,
                            isCurrent:
                                match.localId ===
                                action.payload.newQueryMatches[0].localId,
                        }),
                        state.availQueryMatches
                    );
                }
                state.selectedVariantIdx = List.findIndex(
                    (match) => match.isCurrent,
                    state.availQueryMatches
                );
                state.sourceData = Dict.map(() => null, state.sourceData);
                state.termFrequency = null;
                state.error = undefined;
                state.backlink = undefined;
                state.isBusy = true;
            },
            (state, action, dispatch, ds) => {
                this.loadData(ds, dispatch, state);
            }
        );

        this.addActionSubtypeHandler(
            Actions.TilePartialDataLoaded,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                const resp = action.payload.resp;
                if (resp.source === Source.ASSC) {
                    state.sourceData.assc = resp as SourceData[Source.ASSC];
                } else if (resp.source === Source.IJP) {
                    state.sourceData.ijp = resp as SourceData[Source.IJP];
                }
            }
        );

        this.addActionSubtypeHandler(
            LexCommonActions.TermFrequencyLoaded,
            (action) => action.payload.tileId === this.readDataFromTile,
            (state, action) => {
                // ignore late responses of previously selected variants
                if (
                    action.payload.queryMatchId ===
                    state.availQueryMatches[state.selectedVariantIdx]?.localId
                ) {
                    state.termFrequency = action.payload.data;
                }
            }
        );

        this.addActionSubtypeHandler(
            Actions.TileDataLoaded,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                state.isBusy = false;
                if (action.error) {
                    state.error = appServices.normalizeHttpApiError(
                        action.error
                    );
                }
            }
        );

        this.addActionSubtypeHandler(
            Actions.PlayAudio,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                state.playingAudio = true;
            },
            (state, action, dispatch) => {
                const player = this.appServices.getAudioPlayer();
                player
                    .play(
                        [
                            {
                                url: action.payload.link,
                                format: action.payload.link.split('.').pop(),
                            },
                        ],
                        true
                    )
                    .subscribe({
                        complete: () => {
                            dispatch(Actions.AudioStopped, {
                                tileId: this.tileId,
                            });
                        },
                        error: (err) => {
                            console.error(err);
                            dispatch(Actions.AudioStopped, {
                                tileId: this.tileId,
                            });
                        },
                    });
            }
        );

        this.addActionSubtypeHandler(
            Actions.AudioStopped,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                state.playingAudio = false;
            }
        );
    }

    private loadData(
        streaming: IDataStreaming,
        dispatch: SEDispatcher,
        state: LexOverviewModelState
    ) {
        consumeLexStream(
            streaming.registerTileRequest<LexResponse>({
                tileId: this.tileId,
                queryIdx: 0, // TODO
                otherTileId: this.readDataFromTile,
                otherTileQueryIdx: 0, // TODO
                contentType: 'application/json',
            }),
            {
                sources: [Source.ASSC, Source.IJP],
                // only general data of the first item of each source are displayed
                firstResponseOnly: true,
                onResponse: (resp) => {
                    // borrowed entries (of other variants) are displayed
                    // only by the meaning tile
                    if (
                        !hasVariantSource(
                            state.variants[state.selectedVariantIdx],
                            resp.source
                        )
                    ) {
                        return false;
                    }
                    if (
                        isLexError(resp) ||
                        isAsscData(resp) ||
                        // referred IJP entries (of invalid IDs) are not displayed,
                        // the overview refers to their variants instead
                        (isLexData(resp, Source.IJP) && !resp.data.isReference)
                    ) {
                        dispatch<typeof Actions.TilePartialDataLoaded>({
                            name: Actions.TilePartialDataLoaded.name,
                            payload: {
                                tileId: this.tileId,
                                resp,
                            },
                        });
                        return true;
                    }
                    return false;
                },
                onDone: () => {
                    dispatch<typeof Actions.TileDataLoaded>({
                        name: Actions.TileDataLoaded.name,
                        payload: {
                            tileId: this.tileId,
                            isEmpty: false, // this tile is never empty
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
                            isEmpty: false,
                        },
                    });
                },
            }
        );
    }
}
