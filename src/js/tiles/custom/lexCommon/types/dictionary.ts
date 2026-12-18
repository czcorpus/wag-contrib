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
import { CQLTrace } from '../debug/trace.js';
import {
    Aspect,
    Gender,
    PoS,
    Plurality,
    Source,
    Uninflected,
} from './enums.js';

export interface LexID {
    id: string;
    parentId?: string;
    groupId: string;
    groupOrder: number;
    homonym: number;
    key: LexKey;
}

export interface LexKey {
    lemma: string;
    pos: PoS;
    gender?: Gender;
    aspect?: Aspect;
    uninflected: Uninflected;
    plurality: Plurality;
}

export interface LexItem {
    key: LexKey;
    posSource: Source;
    variantSource: Source;
    sources: { [source: string]: Array<LexID> };
    group: number;
    // deferred variants (corpus-only and archaic) are displayed
    // separately from the regular dictionary variants
    isDeferred?: boolean;
}

export interface LexExtraData {
    corpusId: string;
    variant: LexItem;
    cql?: { [corpusId: string]: string };
    trace?: CQLTrace;
}

export function isLexQueryMatch(
    qm: QueryMatch<any>
): qm is QueryMatch<LexExtraData> {
    return (
        qm.extraData !== undefined &&
        typeof qm.extraData['corpusId'] === 'string' &&
        typeof qm.extraData['variant'] === 'object'
    );
}

export function getCurrentVariant(currQueryMatch: QueryMatch): LexItem {
    return isLexQueryMatch(currQueryMatch) && currQueryMatch.extraData
        ? currQueryMatch.extraData.variant
        : null;
}

export function hasVariantSource(variant: LexItem, source: Source): boolean {
    return !!variant && (variant.sources[source] || []).length > 0;
}

/**
 * getLenderVariants returns variants which can lend their entries
 * (borrowed entries) to the current variant missing them: regular
 * (not deferred) variants of the same corpus lemma and PoS, in their order
 * (e.g. "transfuze" lends its SSC entry to "transfúze", "covid" lends
 * its entries to the corpus variant "kovid")
 */
export function getLenderVariants(
    currQueryMatch: QueryMatch,
    queryMatches: Array<QueryMatch>
): Array<LexItem> {
    const variant = getCurrentVariant(currQueryMatch);
    if (!variant) {
        return [];
    }
    return queryMatches
        .filter(
            (qm) =>
                isLexQueryMatch(qm) &&
                qm.lemma === currQueryMatch.lemma &&
                !qm.extraData.variant.isDeferred &&
                qm.extraData.variant.key.pos === variant.key.pos
        )
        .map((qm) => getCurrentVariant(qm));
}

export interface VariantSource {
    source: Source;
    // variant providing the source entries
    variant: LexItem;
    isBorrowed: boolean;
}

/**
 * findVariantSource returns the first source of the group (in priority order)
 * available for the variant. A regular variant borrows entries of a source
 * it does not have from the lender variants (see getLenderVariants), so a more
 * preferred source of other variant wins over its own less preferred source.
 * A deferred variant borrows entries only if it has none of the sources
 * (e.g. corpus variant), its own entries (e.g. archaic SSJC) are preferred.
 */
export function findVariantSource(
    variant: LexItem,
    lenders: Array<LexItem>,
    group: Array<Source>
): VariantSource | null {
    if (!variant) {
        return null;
    }
    const canBorrow =
        !variant.isDeferred ||
        !group.some((source) => hasVariantSource(variant, source));
    for (const source of group) {
        if (hasVariantSource(variant, source)) {
            return { source, variant, isBorrowed: false };
        }
        const lender = canBorrow
            ? lenders.find((v) => v !== variant && hasVariantSource(v, source))
            : undefined;
        if (lender) {
            return { source, variant: lender, isBorrowed: true };
        }
    }
    return null;
}
