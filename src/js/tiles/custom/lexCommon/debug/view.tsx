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

import * as React from 'react';
import { ViewUtils } from 'kombo';
import { List } from 'cnc-tskit';
import { GlobalComponents } from '../../../../views/common/index.js';
import { isDebugMode } from '../model.js';
import { CQLQuery, CQLToken, CQLTraceStep } from './trace.js';
import { LexExtraData } from '../types/dictionary.js';
import * as S from './styles.js';

/**
 * Tests debug mode after the component is mounted (the URL hash
 * is not available on the server)
 */
export function useDebugMode(): boolean {
    const [debug, setDebug] = React.useState(false);
    React.useEffect(() => {
        setDebug(isDebugMode());
    }, []);
    return debug;
}

const TOKEN_FIELDS: Array<keyof CQLToken> = [
    'lemma',
    'sublemma',
    'pos',
    'gender',
    'aspect',
    'word',
];

function formatToken(token: CQLToken): string {
    const lemma =
        token.sublemma && token.sublemma !== token.lemma
            ? `${token.lemma}/${token.sublemma}`
            : token.lemma;
    return [
        token.word ? `"${token.word}"` : lemma,
        token.pos,
        token.gender ? `g:${token.gender}` : null,
        token.aspect ? `a:${token.aspect}` : null,
    ]
        .filter((v) => !!v)
        .join(' ');
}

function formatQuery(query: CQLQuery): string {
    const tokens = List.map((t) => `[${formatToken(t)}]`, query.tokens).join(
        ' '
    );
    return query.reflexive ? `${tokens} + ${query.reflexive}` : tokens;
}

/**
 * Describes changes of the query made by a rule, the whole new
 * query is returned if the tokens structure changed
 */
function diffQuery(prev: CQLQuery, next: CQLQuery): Array<string> {
    if (
        prev.tokens.length !== next.tokens.length ||
        prev.reflexive !== next.reflexive
    ) {
        return [formatQuery(next)];
    }
    const changes: Array<string> = [];
    next.tokens.forEach((token, i) => {
        const prefix = next.tokens.length > 1 ? `${i + 1}. ` : '';
        for (const field of TOKEN_FIELDS) {
            if ((prev.tokens[i][field] || '') !== (token[field] || '')) {
                changes.push(
                    `${prefix}${field}: ${prev.tokens[i][field] || '∅'} → ${token[field] || '∅'}`
                );
            }
        }
    });
    return changes;
}

/**
 * Lists the base query and queries changed by the rules,
 * each step is described by its changes of the previous query
 */
function describeSteps(
    base: CQLQuery,
    steps: Array<CQLTraceStep>
): Array<{ rule: string; changes: Array<string> }> {
    let prev = base;
    return List.map((step) => {
        const changes = diffQuery(prev, step.query);
        prev = step.query;
        return { rule: step.rule, changes };
    }, steps);
}

export function init(
    ut: ViewUtils<GlobalComponents>
): React.FC<{ extraData: LexExtraData }> {
    // -------------------- <DictLevel /> -------------------------------------------

    const DictLevel: React.FC<{
        level: string;
        blocked: boolean;
        aliasOf: string;
    }> = (props) => {
        if (props.aliasOf) {
            return (
                <S.TraceLevel $level="alias">
                    {ut.translate('lex_common__trace_alias_of')} {props.aliasOf}
                </S.TraceLevel>
            );
        }
        return (
            <>
                <S.TraceLevel $level={props.level}>
                    {ut.translate(`lex_common__trace_level_${props.level}`)}
                </S.TraceLevel>
                {props.blocked ? (
                    <S.TraceLevel $level="blocked">
                        {ut.translate('lex_common__trace_blocked')}
                    </S.TraceLevel>
                ) : null}
            </>
        );
    };

    // -------------------- <Changes /> -------------------------------------------

    const Changes: React.FC<{
        steps: Array<{ rule: string; changes: Array<string> }>;
    }> = (props) => (
        <>
            {List.map(
                (step) => (
                    <div key={step.rule}>
                        <span className="rule">{step.rule}</span>{' '}
                        <code>{step.changes.join(', ')}</code>
                    </div>
                ),
                props.steps
            )}
        </>
    );

    // -------------------- <CQLTraceView /> -------------------------------------------

    const CQLTraceView: React.FC<{ extraData: LexExtraData }> = ({
        extraData,
    }) => {
        const trace = extraData.trace;
        const lexRules = trace.rules || [];
        const lexSteps = describeSteps(trace.query, lexRules);
        // corpus rules are applied to the query changed by lexicon rules
        const lexQuery = List.empty(lexRules)
            ? trace.query
            : List.last(lexRules).query;
        // the searched corpus first
        const corpora = List.sorted(
            (a, b) =>
                a === extraData.corpusId
                    ? -1
                    : b === extraData.corpusId
                      ? 1
                      : a.localeCompare(b),
            Object.keys(trace.corpora || {})
        );

        return (
            <S.CQLTrace>
                <h3>{ut.translate('lex_common__trace_lex_rules')}</h3>
                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>
                                    {ut.translate('lex_common__trace_rule')}
                                </th>
                                <th>
                                    {ut.translate('lex_common__trace_changes')}
                                </th>
                                <th>
                                    {ut.translate('lex_common__trace_query')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <th>
                                    {ut.translate('lex_common__trace_base')}
                                </th>
                                <td />
                                <td>
                                    <code>{formatQuery(trace.query)}</code>
                                </td>
                            </tr>
                            {List.map(
                                (step, i) => (
                                    <tr key={step.rule}>
                                        <th>{step.rule}</th>
                                        <td>
                                            <code>
                                                {lexSteps[i].changes.join(', ')}
                                            </code>
                                        </td>
                                        <td>
                                            <code>
                                                {formatQuery(step.query)}
                                            </code>
                                        </td>
                                    </tr>
                                ),
                                lexRules
                            )}
                        </tbody>
                    </table>
                </div>

                <h3>{ut.translate('lex_common__trace_corpora')}</h3>
                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>
                                    {ut.translate('lex_common__trace_corpus')}
                                </th>
                                <th>
                                    {ut.translate('lex_common__trace_dict')}
                                </th>
                                <th>
                                    {ut.translate('lex_common__trace_changes')}
                                </th>
                                <th>CQL</th>
                            </tr>
                        </thead>
                        <tbody>
                            {List.map((corpusId) => {
                                const corpus = trace.corpora[corpusId];
                                return (
                                    <tr key={corpusId}>
                                        <th>{corpusId}</th>
                                        <td>
                                            <DictLevel
                                                level={corpus.dictLevel}
                                                blocked={
                                                    !!corpus.relaxationBlocked
                                                }
                                                aliasOf={corpus.aliasOf}
                                            />
                                            {List.map(
                                                (entry) => (
                                                    <code
                                                        key={entry}
                                                        className="entry"
                                                    >
                                                        {entry}
                                                    </code>
                                                ),
                                                corpus.dictEntries || []
                                            )}
                                        </td>
                                        <td>
                                            <Changes
                                                steps={describeSteps(
                                                    lexQuery,
                                                    corpus.rules || []
                                                )}
                                            />
                                        </td>
                                        <td>
                                            <code>
                                                {extraData.cql?.[corpusId]}
                                            </code>
                                        </td>
                                    </tr>
                                );
                            }, corpora)}
                        </tbody>
                    </table>
                </div>
            </S.CQLTrace>
        );
    };

    return CQLTraceView;
}
