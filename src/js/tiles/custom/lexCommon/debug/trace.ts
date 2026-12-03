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
import { isLexQueryMatch } from '../types/dictionary.js';

/**
 * Debug mode is enabled by #debug in the URL (like the game debug panel),
 * it shows CQL trace provided by Frodo (search argument `trace=1`)
 */
export function isDebugMode(): boolean {
    return typeof window !== 'undefined' && window.location.hash === '#debug';
}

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
     * dictionary (tags, pos, any, notFound or notSearched)
     */
    dictLevel?: string;
    dictEntries?: Array<string>;
    relaxationBlocked?: boolean;
    rules?: Array<CQLTraceStep>;
    aliasOf?: string;
}

export interface CQLTrace {
    query: CQLQuery;
    rules: Array<CQLTraceStep> | null;
    corpora: { [corpusId: string]: CQLCorpusTrace };
}

export function getCQLTrace(currQueryMatch: QueryMatch): CQLTrace | null {
    return isLexQueryMatch(currQueryMatch) && currQueryMatch.extraData?.trace
        ? currQueryMatch.extraData.trace
        : null;
}
