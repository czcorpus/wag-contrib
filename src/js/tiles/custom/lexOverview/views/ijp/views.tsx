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

import { Dict, List, pipe } from 'cnc-tskit';
import { IActionDispatcher, ViewUtils } from 'kombo';
import * as React from 'react';
import { GlobalComponents } from '../../../../../views/common/index.js';
import {
    CaseData,
    ComparisonData,
    ConjugationData,
} from '../../../lexCommon/types/ijp.js';
import * as LS from '../style.js';
import { IJPData } from '../../../lexCommon/types/ijp.js';
import { initLexComponents } from '../../../lexCommon/components.js';
import { SubtileRow } from '../../../lexCommon/style.js';
import { Source } from '../../../lexCommon/types/enums.js';
import { getValidIjpId } from '../../../lexCommon/api.js';
import { LexItem } from '../../../lexCommon/types/dictionary.js';
import * as S from './style.js';

export function init(
    dispatcher: IActionDispatcher,
    ut: ViewUtils<GlobalComponents>
): {
    Subtile: React.FC<{
        tileId: number;
        data: IJPData;
    }>;
    Reference: React.FC<{
        tileId: number;
        ijpId: string;
        variants: Array<LexItem>;
        handleVariantChange: (variantIdx: number) => void;
        syllabificationOnly?: boolean;
    }>;
    ReferenceRow: React.FC<{
        ijpId: string;
        variants: Array<LexItem>;
        handleVariantChange: (variantIdx: number) => void;
        syllabificationOnly?: boolean;
    }>;
} {
    const lexComponents = initLexComponents(dispatcher, ut);

    // -------------------- <ComparisonTable /> -----------------------------------------------

    const ComparisonTable: React.FC<{
        positive: string;
        comparisonData: ComparisonData;
    }> = (props) => {
        return (
            <LS.DataTable>
                <thead>
                    <tr>
                        <th>
                            {ut.translate('lex_overview__comparison_positive')}
                        </th>
                        <th>
                            {ut.translate(
                                'lex_overview__comparison_comparative'
                            )}
                        </th>
                        <th>
                            {ut.translate(
                                'lex_overview__comparison_superlative'
                            )}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>{props.positive}</td>
                        <td>{props.comparisonData.comparative}</td>
                        <td>{props.comparisonData.superlative}</td>
                    </tr>
                </tbody>
            </LS.DataTable>
        );
    };

    // -------------------- <CaseTable /> -----------------------------------------------

    const CaseTable: React.FC<{
        caseData: CaseData;
    }> = (props) => {
        if (
            pipe(
                props.caseData,
                Dict.toEntries(),
                List.some((v) => v[1].indetermined !== '')
            )
        ) {
            return (
                <LS.DataTable>
                    <thead>
                        <tr>
                            <th className="tableKey">
                                {ut.translate('lex_overview__table_case')}
                            </th>
                            <th>
                                {ut.translate(
                                    'lex_overview__number_indetermined'
                                )}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {pipe(
                            props.caseData,
                            Dict.toEntries(),
                            List.map((data, i) => (
                                <tr key={`${i}:${data[0]}`}>
                                    <td className="tableKey">{i + 1}.</td>
                                    <td>{data[1].indetermined}</td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </LS.DataTable>
            );
        }
        return (
            <LS.DataTable>
                <thead>
                    <tr>
                        <th className="tableKey">
                            {ut.translate('lex_overview__table_case')}
                        </th>
                        <th>{ut.translate('lex_overview__number_singular')}</th>
                        <th>{ut.translate('lex_overview__number_plural')}</th>
                    </tr>
                </thead>
                <tbody>
                    {pipe(
                        props.caseData,
                        Dict.toEntries(),
                        List.map((data, i) => (
                            <tr key={`${i}:${data[0]}`}>
                                <td className="tableKey">{i + 1}.</td>
                                <td>{data[1].singular}</td>
                                <td>{data[1].plural}</td>
                            </tr>
                        ))
                    )}
                </tbody>
            </LS.DataTable>
        );
    };

    // -------------------- <ConjugationTable /> -----------------------------------------------

    const ConjugationTable: React.FC<{
        conjugationData: ConjugationData;
    }> = (props) => {
        return (
            <LS.DataTable>
                <thead>
                    <tr>
                        <th className="tableKey"></th>
                        <th>{ut.translate('lex_overview__number_singular')}</th>
                        <th>{ut.translate('lex_overview__number_plural')}</th>
                    </tr>
                </thead>
                <tbody>
                    {pipe(
                        props.conjugationData.person,
                        Dict.toEntries(),
                        List.map((data) => (
                            <tr key={`person-${data[0]}`}>
                                <td className="tableKey wrap">
                                    {ut.translate(
                                        `lex_overview__conjugation_person_${data[0]}`
                                    )}
                                </td>
                                <td>{data[1].singular}</td>
                                <td>{data[1].plural}</td>
                            </tr>
                        ))
                    )}
                    {!!props.conjugationData.imperative.singular ||
                    !!props.conjugationData.imperative.singular ? (
                        <tr>
                            <td className="tableKey wrap">
                                {ut.translate(
                                    'lex_overview__conjugation_imperative'
                                )}
                            </td>
                            <td>{props.conjugationData.imperative.singular}</td>
                            <td>{props.conjugationData.imperative.plural}</td>
                        </tr>
                    ) : null}
                    {!!props.conjugationData.participle.active ? (
                        <tr>
                            <td className="tableKey wrap">
                                {ut.translate(
                                    'lex_overview__conjugation_participle_active'
                                )}
                            </td>
                            <td colSpan={2}>
                                {props.conjugationData.participle.active}
                            </td>
                        </tr>
                    ) : null}
                    {!!props.conjugationData.participle.passive ? (
                        <tr>
                            <td className="tableKey wrap">
                                {ut.translate(
                                    'lex_overview__conjugation_participle_passive'
                                )}
                            </td>
                            <td colSpan={2}>
                                {props.conjugationData.participle.passive}
                            </td>
                        </tr>
                    ) : null}
                    {!!props.conjugationData.transgressive.past.m.singular ||
                    !!props.conjugationData.transgressive.past.m.plural ? (
                        <tr>
                            <td className="tableKey wrap">
                                {ut.translate(
                                    'lex_overview__conjugation_transgressive_past_m'
                                )}
                            </td>
                            <td>
                                {
                                    props.conjugationData.transgressive.past.m
                                        .singular
                                }
                            </td>
                            <td>
                                {
                                    props.conjugationData.transgressive.past.m
                                        .plural
                                }
                            </td>
                        </tr>
                    ) : null}
                    {!!props.conjugationData.transgressive.past.zs.singular ||
                    !!props.conjugationData.transgressive.past.zs.plural ? (
                        <tr>
                            <td className="tableKey wrap">
                                {ut.translate(
                                    'lex_overview__conjugation_transgressive_past_zs'
                                )}
                            </td>
                            <td>
                                {
                                    props.conjugationData.transgressive.past.zs
                                        .singular
                                }
                            </td>
                            <td>
                                {
                                    props.conjugationData.transgressive.past.zs
                                        .plural
                                }
                            </td>
                        </tr>
                    ) : null}
                    {!!props.conjugationData.transgressive.present.m.singular ||
                    !!props.conjugationData.transgressive.present.m.plural ? (
                        <tr>
                            <td className="tableKey wrap">
                                {ut.translate(
                                    'lex_overview__conjugation_transgressive_present_m'
                                )}
                            </td>
                            <td>
                                {
                                    props.conjugationData.transgressive.present
                                        .m.singular
                                }
                            </td>
                            <td>
                                {
                                    props.conjugationData.transgressive.present
                                        .m.plural
                                }
                            </td>
                        </tr>
                    ) : null}
                    {!!props.conjugationData.transgressive.present.zs
                        .singular ||
                    !!props.conjugationData.transgressive.present.zs.plural ? (
                        <tr>
                            <td className="tableKey wrap">
                                {ut.translate(
                                    'lex_overview__conjugation_transgressive_present_zs'
                                )}
                            </td>
                            <td>
                                {
                                    props.conjugationData.transgressive.present
                                        .zs.singular
                                }
                            </td>
                            <td>
                                {
                                    props.conjugationData.transgressive.present
                                        .zs.plural
                                }
                            </td>
                        </tr>
                    ) : null}
                    {!!props.conjugationData.verbalNoun ? (
                        <tr>
                            <td className="tableKey wrap">
                                {ut.translate(
                                    'lex_overview__conjugation_verbal_noun'
                                )}
                            </td>
                            <td colSpan={2}>
                                {props.conjugationData.verbalNoun}
                            </td>
                        </tr>
                    ) : null}
                </tbody>
            </LS.DataTable>
        );
    };

    // -------------------- <IjpSubtileView /> -----------------------------------------------

    const IjpSubtileView: React.FC<{
        tileId: number;
        data: IJPData;
    }> = (props) => {
        if (
            !props.data.syllabification &&
            !props.data.gender &&
            !props.data.comparison &&
            !props.data.grammarCase &&
            !props.data.conjugation
        ) {
            return null;
        }

        return (
            <lexComponents.Subtile tileId={props.tileId} source={Source.IJP}>
                {props.data.syllabification ? (
                    <SubtileRow>
                        <span className="key">
                            {ut.translate(
                                'lex_overview__overview_syllabification'
                            )}
                            :
                        </span>
                        <span className="value">
                            {props.data.syllabification}
                        </span>
                    </SubtileRow>
                ) : null}

                {props.data.gender ? (
                    <SubtileRow>
                        <span className="key">
                            {ut.translate('lex_overview__overview_gender')}:
                        </span>
                        <span className="value">{props.data.gender}</span>
                    </SubtileRow>
                ) : null}

                {props.data.comparison ? (
                    <SubtileRow>
                        <span className="key">
                            {ut.translate('lex_overview__forms')}:
                        </span>
                        <ComparisonTable
                            positive={props.data.heading}
                            comparisonData={props.data.comparison}
                        />
                    </SubtileRow>
                ) : null}

                {props.data.grammarCase ? (
                    <SubtileRow>
                        <span className="key">
                            {ut.translate('lex_overview__forms')}:
                        </span>
                        <CaseTable caseData={props.data.grammarCase} />
                    </SubtileRow>
                ) : null}

                {props.data.conjugation ? (
                    <SubtileRow>
                        <span className="key">
                            {ut.translate('lex_overview__forms')}:
                        </span>
                        <ConjugationTable
                            conjugationData={props.data.conjugation}
                        />
                    </SubtileRow>
                ) : null}

                {props.data.relatedWords && props.data.relatedWords.length > 0 ? (
                    <SubtileRow>
                        <span className="key">
                            {ut.translate('lex_overview__overview_related_words')}
                            :
                        </span>
                        <span className="value">
                            {props.data.relatedWords.join(', ')}
                        </span>
                    </SubtileRow>
                ) : null}
            </lexComponents.Subtile>
        );
    };

    // -------------------- <IjpReferenceSubtileRow /> -----------------------------------------------

    const IjpReferenceSubtileRow: React.FC<{
        ijpId: string;
        variants: Array<LexItem>;
        handleVariantChange: (variantIdx: number) => void;
        syllabificationOnly?: boolean;
    }> = (props) => {
        const validId = getValidIjpId(props.ijpId);
        const variantIdx = props.variants.findIndex((variant) => {
            return variant.sources[Source.IJP]?.some(
                (sourceItem) => sourceItem.id === validId
            );
        });
        if (variantIdx === -1) {
            return null;
        }
        return (
            <SubtileRow>
                <span className="key">
                    {props.syllabificationOnly
                        ? ut.translate('lex_overview__overview_syllabification')
                        : ut.translate('lex_overview__ijp_reference_key')}
                    :
                </span>
                <span className="value">
                    {ut.translate('lex_overview__ijp_reference_value')}{' '}
                    <S.IJPReference
                        onClick={() => props.handleVariantChange(variantIdx)}
                    >
                        {props.variants[variantIdx].key.lemma}
                    </S.IJPReference>
                </span>
            </SubtileRow>
        );
    };

    // -------------------- <IjpReferenceSubtile /> -----------------------------------------------

    const IjpReferenceSubtile: React.FC<{
        tileId: number;
        ijpId: string;
        variants: Array<LexItem>;
        handleVariantChange: (variantIdx: number) => void;
        syllabificationOnly?: boolean;
    }> = (props) => {
        const validId = getValidIjpId(props.ijpId);
        const variantIdx = props.variants.findIndex((variant) => {
            return variant.sources[Source.IJP]?.some(
                (sourceItem) => sourceItem.id === validId
            );
        });
        if (variantIdx === -1) {
            return null;
        }
        return (
            <lexComponents.Subtile tileId={props.tileId} source={Source.IJP}>
                <IjpReferenceSubtileRow
                    ijpId={props.ijpId}
                    variants={props.variants}
                    handleVariantChange={props.handleVariantChange}
                    syllabificationOnly={props.syllabificationOnly}
                />
            </lexComponents.Subtile>
        );
    };

    return {
        Subtile: IjpSubtileView,
        Reference: IjpReferenceSubtile,
        ReferenceRow: IjpReferenceSubtileRow,
    };
}
