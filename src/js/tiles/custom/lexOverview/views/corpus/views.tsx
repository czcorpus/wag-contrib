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

import { IActionDispatcher, ViewUtils } from 'kombo';
import * as React from 'react';
import { GlobalComponents } from '../../../../../views/common/index.js';
import { SubtileRowSpec } from '../../../lexCommon/subtileBuilder.js';
import { Source } from '../../../lexCommon/types/enums.js';
import * as S from './style.js';

export function init(
    dispatcher: IActionDispatcher,
    ut: ViewUtils<GlobalComponents>
): {
    rows: (corpname: string, ipm: number) => Array<SubtileRowSpec>;
} {
    // upper (exclusive) ipm limits of frequency bands 1..7 (the last one is open)
    const FREQ_BAND_LIMITS = [0.01, 0.1, 1, 10, 100, 1000];
    const NUM_FREQ_BANDS = FREQ_BAND_LIMITS.length + 1;

    const calcFreqBand = (ipm: number): number => {
        if (!ipm) return 0;
        const idx = FREQ_BAND_LIMITS.findIndex((limit) => ipm < limit);
        return idx === -1 ? NUM_FREQ_BANDS : idx + 1;
    };

    const freqBandRange = (band: number): string => {
        if (band === 1) {
            return `< ${ut.formatNumber(FREQ_BAND_LIMITS[0], 2)}`;
        }
        if (band === NUM_FREQ_BANDS) {
            return `\u2265 ${ut.formatNumber(FREQ_BAND_LIMITS[band - 2], 2)}`;
        }
        return `${ut.formatNumber(FREQ_BAND_LIMITS[band - 2], 2)} \u2013 ${ut.formatNumber(FREQ_BAND_LIMITS[band - 1], 2)}`;
    };

    // -------------------- <FreqBand /> -----------------------------------------------

    const FreqBand: React.FC<{
        ipm: number;
    }> = (props) => {
        const freqBand = calcFreqBand(props.ipm);
        const bands = Array.from({ length: NUM_FREQ_BANDS }, (_, i) => i + 1);
        return (
            <S.FreqBand>
                {bands.map((v) => (
                    <S.FreqBandColumn key={v} title={`${freqBandRange(v)} ipm`}>
                        <S.FreqBlock
                            className={`block ${v > freqBand ? 'empty-block' : ''}`}
                            $height={v / NUM_FREQ_BANDS}
                            $opacity={
                                v < freqBand
                                    ? 1 - (0.8 * (freqBand - v)) / NUM_FREQ_BANDS
                                    : 1
                            }
                        />
                    </S.FreqBandColumn>
                ))}
            </S.FreqBand>
        );
    };

    // two decimal places by default, small values are shown
    // with (at least) two significant digits
    const ipmFractionDigits = (ipm: number): number =>
        ipm > 0 && ipm < 1 ? Math.max(2, 1 - Math.floor(Math.log10(ipm))) : 2;

    // -------------------- rows -----------------------------------------------

    const rows = (corpname: string, ipm: number): Array<SubtileRowSpec> => {
        const footer = { source: Source.Corpus, corpname };
        return [
            {
                key: 'corpus-freq-band',
                footer,
                label: ut.translate('wordfreq__freq_bands'),
                value: (
                    <span className="value" style={{ display: 'inline-block' }}>
                        <FreqBand ipm={ipm} />
                    </span>
                ),
            },
            {
                key: 'corpus-ipm',
                footer,
                label: ut.translate('wordfreq__ipm'),
                value: ut.formatNumber(ipm, ipmFractionDigits(ipm)),
            },
        ];
    };

    return { rows };
}
