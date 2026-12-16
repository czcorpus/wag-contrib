/*
 * Copyright 2021 Tomas Machalek <tomas.machalek@gmail.com>
 * Copyright 2021 Institute of the Czech National Corpus,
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

import { IActionQueue } from 'kombo';
import { Dict, List } from 'cnc-tskit';

import { IAppServices } from '../../../appServices.js';
import {
    QueryMatch,
    testIsDictMatch,
    LemmatizationLevel,
    testIsMultiWordMatch,
} from '../../../query/index.js';
import { Data, mkEmptyData } from './common.js';
import { Actions as GlobalActions } from '../../../models/actions.js';
import { Actions } from './actions.js';
import { PoSValues } from '../../../postag.js';
import { HexKspApi, KSPRequestArgs } from './api.js';
import { TileStatelessModel } from '../../../models/tiles/base.js';

export interface HexModelState {
    isBusy: boolean;
    error: string;
    data: Data;
    isAltViewMode: boolean;
    isTweakMode: boolean;
    word: string;
    serviceInfoUrl: string;
    currQueryMatches: Array<QueryMatch>;
}

export interface HexModelArgs {
    dispatcher: IActionQueue;
    initState: HexModelState;
    tileId: number;
    api: HexKspApi;
    appServices: IAppServices;
    lemLevelSupport: Array<LemmatizationLevel>;
    multiWordSupport: boolean;
    dependentTiles: Array<number>;
}

const posArgMapping = {
    [PoSValues.NOUN]: 'pos[1]',
    [PoSValues.ADJECTIVE]: 'pos[2]',
    [PoSValues.PRONOUN]: 'pos[3]',
    [PoSValues.NUMERAL]: 'pos[4]',
    [PoSValues.VERB]: 'pos[5]',
    [PoSValues.ADVERB]: 'pos[6]',
    [PoSValues.PREPOSITION]: 'pos[7]',
    [PoSValues.CONJUNCTION]: 'pos[8]',
    [PoSValues.PARTICLE]: 'pos[9]',
    [PoSValues.INTERJECTION]: 'pos[10]',
};

function exportPosArgs(args: KSPRequestArgs, match: QueryMatch): void {
    const wordPos = match.pos[0];
    if (wordPos === undefined) {
        Dict.forEach((v, _) => {
            args[v] = 'on';
        }, posArgMapping);
    } else {
        args[posArgMapping[wordPos.value]] = 'on';
    }
}

export class HexModel extends TileStatelessModel<HexModelState> {
    private readonly api: HexKspApi;

    constructor({
        dispatcher,
        initState,
        api,
        tileId,
        appServices,
        lemLevelSupport,
        multiWordSupport,
        dependentTiles,
    }: HexModelArgs) {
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
                state.isBusy = true;
                state.error = null;
                state.word = '';
                state.data = mkEmptyData();
            },
            (state, action, dispatch, ds) => {
                const match = state.currQueryMatches[0];
                const args: KSPRequestArgs = {
                    q: match.lemma,
                    sort: 'a',
                    src: 'all',
                    met: 'kw',
                    min: 3, // TODO user configurable
                    alpha: 100, // TODO user configurable
                    lang: 'cz',
                };
                exportPosArgs(args, match);
                const currMatch = state.currQueryMatches[0];
                this.api
                    .call(
                        ds,
                        this.tileId,
                        0,
                        this.isSupportedQueryMatch(currMatch) ? args : null
                    )
                    .subscribe({
                        next: (data) => {
                            dispatch<typeof Actions.TileDataLoaded>({
                                name: Actions.TileDataLoaded.name,
                                payload: {
                                    tileId: this.tileId,
                                    isEmpty: false,
                                    data: data,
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
                                    data: mkEmptyData(),
                                },
                            });
                        },
                    });
            }
        );
        this.addActionSubtypeHandler<typeof Actions.TileDataLoaded>(
            Actions.TileDataLoaded.name,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                state.isBusy = false;
                state.word = state.currQueryMatches[0].word;
                if (action.error) {
                    state.error = appServices.normalizeHttpApiError(action.error);
                } else {
                    state.data = action.payload.data;
                }
            }
        );

        this.addActionHandler<typeof GlobalActions.EnableAltViewMode>(
            GlobalActions.EnableAltViewMode.name,
            (state, action) => {
                if (action.payload.ident === this.tileId) {
                    state.isAltViewMode = true;
                }
            }
        );
        this.addActionHandler<typeof GlobalActions.DisableAltViewMode>(
            GlobalActions.DisableAltViewMode.name,
            (state, action) => {
                if (action.payload.ident === this.tileId) {
                    state.isAltViewMode = false;
                }
            }
        );
    }

    private isSupportedQueryMatch(cm: QueryMatch): boolean {
        if (testIsMultiWordMatch(cm) && !this.multiWordSupport) {
            return false;
        }
        return testIsDictMatch(cm);
    }
}
