/*
 * Copyright (c) 2021 Charles University in Prague, Faculty of Arts,
 *                    Institute of the Czech National Corpus
 * Copyright (c) 2021 Martin Zimandl <martin.zimandl@gmail.com>
 *
 * This program is free software; you can redistribute it and/or
 * modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation; version 2
 * dated June, 1991.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.

 * You should have received a copy of the GNU General Public License
 * along with this program; if not, write to the Free Software
 * Foundation, Inc., 51 Franklin Street, Fifth Floor, Boston, MA  02110-1301, USA.
 */

import { styled } from 'styled-components';
import { Theme } from '../../../../../page/theme.js';
import { getLexTheme } from '../../../lexCommon/theme.js';

// ------------- <FreqBand /> -----------------------------

export const FreqBand = styled.span<{ theme: Theme }>`
    display: flex;
    flex-wrap: nowrap;
    align-items: stretch;
    font-size: 1.4em;
    margin: 0.5em 0;
`;

// full-height column around a block so the whole band height
// (including the space above lower blocks) can be hovered
export const FreqBandColumn = styled.span`
    display: flex;
    align-items: flex-end;
    padding-right: 0.2em;
`;

export const FreqBlock = styled.span<{
    theme: Theme;
    $height: number;
    $opacity: number;
}>`
    width: 1.1em;
    height: ${(props) => props.$height}em;
    filter: opacity(${(props) => props.$opacity});
    background-color: ${(props) => props.theme.colorDefaultText};

    &.empty-block {
        background-color: ${(props) => props.theme.colorDefaultText}16;
        border: solid 1px ${(props) => props.theme.colorDefaultText}16;
    }
`;
