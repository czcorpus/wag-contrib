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
import { List } from 'cnc-tskit';

export interface SubtileFooter {
    source: string | Array<string>;
    corpname?: string;
    more?: { label: string; url?: string; onclick?: (e) => void };
}

export interface SubtileRowSpec {
    key: string;
    footer: SubtileFooter;
    label: string;
    value: React.ReactNode;
}

export interface SubtileGroup {
    footer: SubtileFooter;
    rows: Array<SubtileRowSpec>;
}

const sameFooter = (a: SubtileFooter, b: SubtileFooter): boolean =>
    [].concat(a.source).join(',') === [].concat(b.source).join(',') &&
    a.corpname === b.corpname &&
    !a.more === !b.more &&
    a.more?.label === b.more?.label &&
    a.more?.url === b.more?.url;

/**
 * Groups consecutive rows with the same footer into subtiles.
 * Each call produces its own groups, so rows from separate calls
 * are never merged together.
 */
export const buildSubtiles = (
    rows: Array<SubtileRowSpec | null | undefined>
): Array<SubtileGroup> =>
    List.reduce(
        (acc, row) => {
            if (!row) {
                return acc;
            }
            const last = acc[acc.length - 1];
            if (last && sameFooter(last.footer, row.footer)) {
                last.rows.push(row);
            } else {
                acc.push({ footer: row.footer, rows: [row] });
            }
            return acc;
        },
        [] as Array<SubtileGroup>,
        rows
    );
