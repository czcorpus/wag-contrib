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
import { CoreTileComponentProps, TileComponent } from '../../../page/tile.js';
import { GlobalComponents } from '../../../views/common/index.js';
import { Theme } from '../../../page/theme.js';
import { LexCommonModel } from './model.js';
import { isLexQueryMatch } from './types/dictionary.js';
import { getCQLTrace } from './debug/trace.js';
import { init as gameViewInit } from './game/view.js';
import { init as debugViewInit, useDebugMode } from './debug/view.js';

export function init(
    ut: ViewUtils<GlobalComponents>,
    theme: Theme,
    model: LexCommonModel
): TileComponent {
    const globalComponents = ut.getComponents();
    const SlovoskopGame = gameViewInit(ut, theme);
    const CQLTraceView = debugViewInit(ut);

    // -------------------- <LexCommonTileView /> ---------------------------------------

    const LexCommonTileView: React.FC<CoreTileComponentProps> = (props) => {
        const state = useModel(model);
        const debug = useDebugMode();
        const trace = debug ? getCQLTrace(state.currQueryMatch) : null;

        if (!state.easterEgg && !trace) {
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
                {state.easterEgg ? (
                    <SlovoskopGame words={state.easterEggWords} />
                ) : (
                    isLexQueryMatch(state.currQueryMatch) && (
                        <CQLTraceView
                            trace={trace}
                            cql={state.currQueryMatch.extraData.cql}
                            searchedCorpusId={
                                state.currQueryMatch.extraData.corpusId
                            }
                        />
                    )
                )}
            </globalComponents.TileWrapper>
        );
    };

    return LexCommonTileView;
}
