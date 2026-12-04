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

import { List } from 'cnc-tskit';
import { IActionDispatcher, ViewUtils } from 'kombo';
import * as React from 'react';
import { GlobalComponents } from '../../../../../views/common/index.js';
import * as S from '../style.js';
import { initLexComponents } from '../../../lexCommon/components.js';
import { SubtileRow } from '../../../lexCommon/style.js';
import { Source } from '../../../lexCommon/types/enums.js';
import { FormStruct, VariantData } from '../../../lexCommon/types/assc.js';

export function init(
    dispatcher: IActionDispatcher,
    ut: ViewUtils<GlobalComponents>
): {
    Subtile: React.FC<
        React.PropsWithChildren<{
            tileId: number;
            variant: VariantData;
            ijpReference?: React.FC;
        }>
    >;
} {
    const lexComponents = initLexComponents(dispatcher, ut);

    // -------------------- <FormsTable /> -----------------------------------------------

    const FormsTable: React.FC<{
        basicForm: string;
        forms: Array<FormStruct>;
    }> = (props) => {
        return (
            <S.DataTable>
                <tbody>
                    <tr>
                        <td className="tableKey">
                            {ut.translate('lex_overview__basic_form')}
                        </td>
                        <td className="tableValue">{props.basicForm}</td>
                    </tr>
                    {List.map(
                        (item, index) => (
                            <tr key={`${item.key}-${index}`}>
                                <td className="tableKey">
                                    {List.empty(item.values) ? null : item.key}
                                </td>
                                <td className="tableValue">
                                    {List.empty(item.values)
                                        ? item.key
                                        : List.map(
                                              (value, i) => (
                                                  <React.Fragment
                                                      key={`${item.key}-${i}-${value.value}-${value.comment ?? ''}`}
                                                  >
                                                      {i > 0 ? ', ' : null}
                                                      {value.comment ? (
                                                          <span className="comment">
                                                              {value.comment}{' '}
                                                          </span>
                                                      ) : null}
                                                      {value.value}
                                                  </React.Fragment>
                                              ),
                                              item.values
                                          )}
                                </td>
                            </tr>
                        ),
                        props.forms
                    )}
                </tbody>
            </S.DataTable>
        );
    };

    // -------------------- <AsscSubtileView /> -----------------------------------------------

    const AsscSubtileView: React.FC<
        React.PropsWithChildren<{
            tileId: number;
            variant: VariantData;
        }>
    > = (props) => {
        return (
            <lexComponents.Subtile tileId={props.tileId} source={Source.ASSC}>
                {props.children}
                {!List.empty(props.variant.forms) ? (
                    <SubtileRow>
                        <span className="key">
                            {ut.translate('lex_overview__forms')}:
                        </span>
                        <FormsTable
                            basicForm={props.variant.key}
                            forms={props.variant.forms}
                        />
                    </SubtileRow>
                ) : null}
            </lexComponents.Subtile>
        );
    };

    return {
        Subtile: AsscSubtileView,
    };
}
