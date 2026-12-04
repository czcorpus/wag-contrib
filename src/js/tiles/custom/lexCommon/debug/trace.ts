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

import { QueryMatch } from '../../../../query/index.js';
import { isLexQueryMatch, LexExtraData } from '../types/dictionary.js';

export interface CQLToken {
    lemma?: string;
    sublemma?: string;
    pos?: string;
    gender?: string;
    aspect?: string;
    word?: string;
}

export interface CQLQuery {
    tokens: Array<CQLToken>;
    reflexive?: string;
}

/**
 * Query changed by the rule
 */
export interface CQLTraceStep {
    rule: string;
    query: CQLQuery;
}

export interface CQLCorpusTrace {
    /**
     * Level of restrictions the query was found with in the corpus
     * dictionary (tags, pos, any, notFound), notSearched is used for corpora
     * without dictionary and queries of multiple tokens
     */
    dictLevel?: string;
    dictEntries?: Array<string>;
    relaxationBlocked?: boolean;
    rules?: Array<CQLTraceStep>;
    aliasOf?: string;
}

export interface CQLTrace {
    query: CQLQuery;
    rules?: Array<CQLTraceStep>;
    corpora: { [corpusId: string]: CQLCorpusTrace };
}

/**
 * Returns extra data of the query match if they contain CQL trace
 * (provided by Frodo on request only, search argument `trace=1`)
 */
export function getTracedExtraData(
    currQueryMatch: QueryMatch
): LexExtraData | null {
    return isLexQueryMatch(currQueryMatch) && currQueryMatch.extraData?.trace
        ? currQueryMatch.extraData
        : null;
}
