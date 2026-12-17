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

import { IActionDispatcher, ViewUtils, useModel } from 'kombo';
import * as React from 'react';
import { Theme } from '../../../page/theme.js';
import { CoreTileComponentProps, TileComponent } from '../../../page/tile.js';
import { LexEtymologyModel } from './model.js';
import * as S from './style.js';
import { GlobalComponents } from '../../../views/common/index.js';
import { Source } from '../lexCommon/types/enums.js';
import { overrideFooterStyle } from '../lexCommon/theme.js';

export function init(
    dispatcher: IActionDispatcher,
    ut: ViewUtils<GlobalComponents>,
    theme: Theme,
    model: LexEtymologyModel
): TileComponent {
    const globalComponents = ut.getComponents();

    // -------------------- <LexEtymologyTileView /> -----------------------------------------------

    const LexEtymologyTileView: React.FC<CoreTileComponentProps> = (props) => {
        const state = useModel(model);

        return (
            <globalComponents.TileWrapper
                tileId={props.tileId}
                isBusy={state.isBusy}
                error={state.error}
                hasData={!!state.data}
                noDataMessage={ut.translate('lex_common__not_found')}
                sourceIdent={{
                    label: ut.translate('lex_common__source_ces'),
                    corp: Source.CES,
                }}
                supportsTileReload={props.supportsReloadOnError}
                isSubtileContainer={props.isSubtileContainer}
                issueReportingUrl={props.issueReportingUrl}
                extraStyle={overrideFooterStyle(theme)}
            >
                <S.EtymologyTileView>
                    <p
                        className="entry"
                        dangerouslySetInnerHTML={{ __html: state.data }}
                    />
                </S.EtymologyTileView>
            </globalComponents.TileWrapper>
        );
    };

    return LexEtymologyTileView;
}
