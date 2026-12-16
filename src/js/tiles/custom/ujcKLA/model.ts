/*
 * Copyright 2022 Martin Zimandl <martin.zimandl@gmail.com>
 * Copyright 2022 Institute of the Czech National Corpus,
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
import { createEmptyData, DataStructure } from './common.js';
import { Actions as GlobalActions } from '../../../models/actions.js';
import { Actions } from './actions.js';
import { List } from 'cnc-tskit';
import { map } from 'rxjs';
import { UjcKLAArgs, UjcKLAApi } from './api.js';
import {
    findCurrQueryMatch,
    LemmatizationLevel,
    QueryMatch,
    RecognizedQueries,
} from '../../../query/index.js';
import { getCurrentVariant } from '../lexCommon/types/dictionary.js';
import { IDataStreaming } from '../../../page/streaming.js';
import { TileStatelessModel } from '../../../models/tiles/base.js';

export interface UjcKLAModelState {
    isBusy: boolean;
    queries: Array<string>;
    maxImages: number;
    data: DataStructure;
    error: string;
}

export interface UjcKLAModelArgs {
    dispatcher: IActionQueue;
    initState: UjcKLAModelState;
    tileId: number;
    api: UjcKLAApi;
    appServices: IAppServices;
    queryMatches: RecognizedQueries;
    lemLevelSupport: Array<LemmatizationLevel>;
    multiWordSupport: boolean;
    dependentTiles: Array<number>;
}

export class UjcKLAModel extends TileStatelessModel<UjcKLAModelState> {
    private readonly api: UjcKLAApi;

    constructor({
        dispatcher,
        initState,
        api,
        tileId,
        appServices,
        queryMatches,
        dependentTiles,
        lemLevelSupport,
        multiWordSupport,
    }: UjcKLAModelArgs) {
        super({
            dispatcher,
            initState,
            tileId,
            appServices,
            dependentTiles,
            lemLevelSupport,
            multiWordSupport,
        });
        this.api = api;

        this.addSearchActionHandler(
            (state, action) => {
                let queryMatch: QueryMatch;
                if (!!action.payload?.newQueryMatches) {
                    queryMatch = action.payload.newQueryMatches[0];
                } else {
                    queryMatch = findCurrQueryMatch(List.head(queryMatches));
                }
                const variant = getCurrentVariant(queryMatch);
                if (variant) {
                    state.queries = [variant.key.lemma];
                } else {
                    state.queries = [queryMatch.lemma || queryMatch.word];
                }

                state.isBusy = true;
                state.error = null;
                state.data = createEmptyData();
            },
            (state, action, dispatch, ds) => {
                this.loadData(ds, dispatch, state);
            }
        );

        this.addActionSubtypeHandler(
            Actions.TileDataLoaded,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                state.isBusy = false;
                if (action.error) {
                    state.error = appServices.normalizeHttpApiError(action.error);
                } else {
                    state.data = action.payload.data;
                }
            }
        );

        this.addActionSubtypeHandler(
            GlobalActions.GetSourceInfo,
            (action) => action.payload.tileId === this.tileId,
            null,
            (state, action, dispatch) => {
                this.api
                    .getSourceDescription(
                        appServices.dataStreaming(),
                        this.tileId,
                        appServices.getISO639UILang(),
                        ''
                    )
                    .pipe(
                        map((data) => {
                            const term =
                                state.data.query || List.head(state.queries);
                            if (term) {
                                data.backlink = {
                                    key: appServices.translate(
                                        'lex_common__term'
                                    ),
                                    links: [
                                        {
                                            label: term,
                                            url: this.getBacklinkURL(
                                                term
                                            ).toString(),
                                        },
                                    ],
                                };
                            }
                            return data;
                        })
                    )
                    .subscribe({
                        next: (data) => {
                            dispatch({
                                name: GlobalActions.GetSourceInfoDone.name,
                                payload: {
                                    tileId: this.tileId,
                                    data: data,
                                },
                            });
                        },
                        error: (err) => {
                            console.error(err);
                            dispatch({
                                name: GlobalActions.GetSourceInfoDone.name,
                                error: err,
                            });
                        },
                    });
            }
        );
    }

    private getBacklinkURL(term: string): URL {
        const url = new URL('https://psjc.ujc.cas.cz/search.php');
        url.searchParams.set('hledej', 'Hledej');
        url.searchParams.set('heslo', term);
        url.searchParams.set('where', 'hesla');
        url.searchParams.set('zobraz_cards', 'cards');
        url.searchParams.set('not_initial', '1');
        return url;
    }

    private loadData(
        streaming: IDataStreaming,
        dispatch: SEDispatcher,
        state: UjcKLAModelState
    ) {
        const args: UjcKLAArgs = {
            q: state.queries,
            maxImages: state.maxImages,
        };
        this.api.call(streaming, this.tileId, 0, args).subscribe({
            next: (data) => {
                dispatch<typeof Actions.TileDataLoaded>({
                    name: Actions.TileDataLoaded.name,
                    payload: {
                        tileId: this.tileId,
                        isEmpty: false,
                        data,
                    },
                });
            },
            error: (error) => {
                console.error(error);
                dispatch<typeof Actions.TileDataLoaded>({
                    name: Actions.TileDataLoaded.name,
                    error,
                    payload: {
                        tileId: this.tileId,
                        isEmpty: true,
                        data: createEmptyData(),
                    },
                });
            },
        });
    }
}
