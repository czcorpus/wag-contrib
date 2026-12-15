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
import {
    LemmatizationLevel,
    QueryMatch,
    testHasPreparedCQL,
} from '../../../query/index.js';
import { Actions as GlobalActions } from '../../../models/actions.js';
import { Actions } from './actions.js';
import { getCurrentVariant, isLexQueryMatch } from './types/dictionary.js';
import { getTracedExtraData } from './debug/trace.js';
import { getIdWithParent, isValidIjpId, LexApi, LexArgs } from './api.js';
import { LexSourceApi } from './sourceApi.js';
import { List, pipe } from 'cnc-tskit';
import { IDataStreaming } from '../../../page/streaming.js';
import { TileStatelessModel } from '../../../models/tiles/base.js';
import { isValidSource, Source } from './types/enums.js';
import { TermFrequencyApi } from '../../../api/vendor/mquery/termFrequency.js';
import {
    catchError,
    EMPTY,
    map,
    Observable,
    of as rxOf,
    Subscription,
    switchMap,
    timer,
} from 'rxjs';

export interface LexCommonModelState {
    currQueryMatch: QueryMatch;
    easterEgg: boolean;
    easterEggWords: Array<string>;
}

const EASTER_EGG_WORD = 'slovoskop';

export function isEasterEggQuery(qm: QueryMatch | undefined): boolean {
    return (
        !!qm &&
        [qm.word, qm.lemma].some(
            (v) => typeof v === 'string' && v.toLowerCase() === EASTER_EGG_WORD
        )
    );
}

export function isDebugMode(): boolean {
    return typeof window !== 'undefined' && window.location.hash === '#debug';
}

export function isTileVisible(state: LexCommonModelState): boolean {
    return (
        state.easterEgg ||
        (isDebugMode() && !!getTracedExtraData(state.currQueryMatch))
    );
}

export interface LexCommonModelArgs {
    dispatcher: IActionQueue;
    initState: LexCommonModelState;
    tileId: number;
    appServices: IAppServices;
    lemLevelSupport: Array<LemmatizationLevel>;
    multiWordSupport: boolean;
    dependentTiles: Array<number>;
    lexApi: LexApi;
    termFrequencyApi: TermFrequencyApi | null;
    sourceApi: LexSourceApi;
    easterEggWordsURL?: string;
    easterEggRefreshSecs?: number;
}

export class LexCommonModel extends TileStatelessModel<LexCommonModelState> {
    private readonly lexApi: LexApi;

    private readonly termFrequencyApi: TermFrequencyApi | null;

    private readonly sourceApi: LexSourceApi;

    private readonly easterEggWordsURL: string | undefined;

    private readonly easterEggRefreshSecs: number;

    /** running loading of easter egg words (so it can be stopped) */
    private easterEggWordsLoading: Subscription | null = null;

    constructor({
        dispatcher,
        initState,
        tileId,
        appServices,
        lexApi,
        termFrequencyApi,
        sourceApi,
        dependentTiles,
        lemLevelSupport,
        multiWordSupport,
        easterEggWordsURL,
        easterEggRefreshSecs,
    }: LexCommonModelArgs) {
        super({
            dispatcher,
            initState,
            tileId,
            appServices,
            dependentTiles,
            lemLevelSupport,
            multiWordSupport,
        });
        this.lexApi = lexApi;
        this.termFrequencyApi = termFrequencyApi;
        this.sourceApi = sourceApi;
        this.easterEggWordsURL = easterEggWordsURL;
        this.easterEggRefreshSecs = easterEggRefreshSecs || 0;

        this.addSearchActionHandler(
            (state, action) => {
                if (!!action.payload?.newQueryMatches) {
                    state.currQueryMatch = action.payload.newQueryMatches[0];
                }
                state.easterEgg = isEasterEggQuery(state.currQueryMatch);
            },
            (state, action, dispatch, ds) => {
                // this instantly hides tile from layout
                // (unless the easter egg or CQL trace in debug mode is shown)
                dispatch<typeof Actions.TileDataLoaded>({
                    name: Actions.TileDataLoaded.name,
                    payload: {
                        tileId: this.tileId,
                        isEmpty: !isTileVisible(state),
                    },
                });
                this.loadData(state, ds, dispatch);
                this.loadTermFrequency(state, ds, dispatch);
                if (state.easterEgg) {
                    this.startLoadingEasterEggWords(dispatch);
                } else {
                    this.stopLoadingEasterEggWords();
                }
            }
        );

        this.addActionSubtypeHandler(
            Actions.SetEasterEggWords,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                // an empty list would leave an empty sea - keep the old words
                if (action.payload.words.length > 0) {
                    state.easterEggWords = action.payload.words;
                }
            }
        );

        this.addActionSubtypeHandler(
            Actions.TileDataLoaded,
            (action) => action.payload.tileId === this.tileId,
            (state, action) => {
                if (action.error) {
                    console.log(action.error);
                }
            }
        );

        this.addActionSubtypeHandler(
            GlobalActions.GetSourceInfo,
            (action) =>
                List.some(
                    (tileId) => tileId === action.payload.tileId,
                    this.dependentTiles
                ),
            null,
            (state, action, dispatch) => {
                const sourceId = action.payload.corpusId; // todo change to sourceId
                this.sourceApi
                    .getSourceDescription(
                        this.appServices
                            .dataStreaming()
                            .startNewSubgroup(this.tileId),
                        this.tileId,
                        this.appServices.getISO639UILang(),
                        sourceId // todo change to sourceId
                    )
                    .pipe(
                        map((data) => {
                            if (isValidSource(sourceId)) {
                                const variant = getCurrentVariant(
                                    state.currQueryMatch
                                );
                                if (
                                    variant &&
                                    this.sourceApi.isBacklinkSupported(sourceId)
                                ) {
                                    data.backlink = {
                                        key:
                                            List.size(
                                                variant.sources[sourceId]
                                            ) > 1
                                                ? this.appServices.translate(
                                                      'lex_common__terms'
                                                  )
                                                : this.appServices.translate(
                                                      'lex_common__term'
                                                  ),
                                        links: List.map((sourceItem) => {
                                            const greek = this.homonymToGreek(
                                                sourceItem.homonym
                                            );
                                            return {
                                                label: `${sourceItem.key.lemma}${greek ? ' ' + greek : ''}`,
                                                url: this.sourceApi
                                                    .getBacklinkURL(
                                                        sourceId as Source,
                                                        sourceItem.id
                                                    )
                                                    .toString(),
                                            };
                                        }, variant.sources[sourceId] || []),
                                    };
                                }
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

    private loadData(
        state: LexCommonModelState,
        streaming: IDataStreaming,
        dispatch: SEDispatcher
    ) {
        const variant = getCurrentVariant(state.currQueryMatch);
        const args: LexArgs = {
            asscIds:
                variant && variant.sources[Source.ASSC]
                    ? pipe(
                          variant.sources[Source.ASSC],
                          List.map((v) => v.id),
                          List.reduce(
                              (acc, curr, i) => List.addUnique(curr, acc),
                              []
                          )
                      )
                    : [],
            ijpIds:
                variant && variant.sources[Source.IJP]
                    ? pipe(
                          variant.sources[Source.IJP],
                          List.map((v) => v.id),
                          List.reduce(
                              (acc, curr, i) => List.addUnique(curr, acc),
                              []
                          ),
                          List.filter((id) => isValidIjpId(id))
                      )
                    : [],
            sscIds:
                variant && variant.sources[Source.SSC]
                    ? pipe(
                          variant.sources[Source.SSC],
                          List.map((v) => getIdWithParent(v)),
                          List.reduce(
                              (acc, curr, i) => List.addUnique(curr, acc),
                              []
                          )
                      )
                    : [],
            ssjcIds:
                variant && variant.sources[Source.SSJC]
                    ? pipe(
                          variant.sources[Source.SSJC],
                          List.map((v) => v.id),
                          List.reduce(
                              (acc, curr, i) => List.addUnique(curr, acc),
                              []
                          )
                      )
                    : [],
        };
        this.lexApi.call(streaming, this.tileId, 0, args).subscribe({
            complete: () => {
                dispatch<typeof Actions.TileDataLoaded>({
                    name: Actions.TileDataLoaded.name,
                    payload: {
                        tileId: this.tileId,
                        isEmpty: !isTileVisible(state),
                    },
                });
            },
            error: (err) => {
                console.error('lex api error:', err);
            },
        });
    }

    /**
     * Query matches missing in the corpus dictionary (e.g. multi-word ones)
     * have no frequency, so we ask for the frequency of their CQL query.
     */
    private loadTermFrequency(
        state: LexCommonModelState,
        streaming: IDataStreaming,
        dispatch: SEDispatcher
    ) {
        const match = state.currQueryMatch;
        if (
            !this.termFrequencyApi ||
            !isLexQueryMatch(match) ||
            match.abs > 0 ||
            !testHasPreparedCQL(match, match.extraData.corpusId)
        ) {
            return;
        }
        const corpname = match.extraData.corpusId;
        this.termFrequencyApi
            .call(streaming, this.tileId, 1, {
                corpname,
                q: match.extraData.cql[corpname],
            })
            .subscribe({
                next: (data) => {
                    dispatch<typeof Actions.TermFrequencyLoaded>({
                        name: Actions.TermFrequencyLoaded.name,
                        payload: {
                            tileId: this.tileId,
                            queryMatchId: match.localId,
                            data,
                        },
                    });
                },
                error: (err) => {
                    console.error('term frequency error:', err);
                },
            });
    }

    private startLoadingEasterEggWords(dispatch: SEDispatcher): void {
        this.stopLoadingEasterEggWords();
        const url = this.easterEggWordsURL;
        if (!url) {
            return;
        }
        // timer(0, period) emits immediately and then every period ms
        const ticks: Observable<number> =
            this.easterEggRefreshSecs > 0
                ? timer(0, this.easterEggRefreshSecs * 1000)
                : rxOf(0);
        this.easterEggWordsLoading = ticks
            .pipe(
                // switchMap cancels a request still running when the next
                // tick comes, so slow responses cannot arrive out of order
                switchMap(() =>
                    this.lexApi
                        .getWords(
                            // every load needs its own stream subgroup -
                            // the main stream of the search is already used up
                            this.appServices
                                .dataStreaming()
                                .startNewSubgroup(this.tileId),
                            this.tileId,
                            url
                        )
                        .pipe(
                            // a failed request must not end the whole refreshing
                            catchError((err) => {
                                console.warn(
                                    'easter egg words not loaded:',
                                    err
                                );
                                return EMPTY;
                            })
                        )
                )
            )
            .subscribe((data) => {
                dispatch<typeof Actions.SetEasterEggWords>({
                    name: Actions.SetEasterEggWords.name,
                    payload: {
                        tileId: this.tileId,
                        words: data,
                    },
                });
            });
    }

    private stopLoadingEasterEggWords(): void {
        this.easterEggWordsLoading?.unsubscribe();
        this.easterEggWordsLoading = null;
    }

    private homonymToGreek(homonym: number): string {
        switch (homonym) {
            case 1:
                return 'I';
            case 2:
                return 'II';
            case 3:
                return 'III';
            case 4:
                return 'IV';
            case 5:
                return 'V';
            case 6:
                return 'VI';
            case 7:
                return 'VII';
            case 8:
                return 'VIII';
            case 9:
                return 'IX';
            default:
                return '';
        }
    }
}
