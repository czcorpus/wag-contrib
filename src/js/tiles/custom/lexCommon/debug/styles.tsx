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

import { styled } from 'styled-components';
import { Theme } from '../../../../page/theme.js';

const TRACE_LEVEL_COLORS: { [level: string]: string } = {
    tags: '#3a9a5b',
    pos: '#c98a1b',
    any: '#c98a1b',
    notFound: '#d0473f',
    blocked: '#d0473f',
};

export const CQLTrace = styled.div<{ theme: Theme }>`
    font-size: 0.9em;
    display: flex;
    flex-direction: column;
    gap: 0.5em;

    h3 {
        margin: 0.5em 0 0 0;
        font-size: 1em;
        font-family: ${(props) => props.theme.condensedFontFamily};
        color: ${(props) => props.theme.colorLightText};
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    code {
        font-family: ui-monospace, Menlo, Consolas, monospace;
        font-size: 0.95em;
        overflow-wrap: anywhere;
    }

    .rule {
        font-family: ${(props) => props.theme.condensedFontFamily};
        color: ${(props) => props.theme.colorLightText};
    }

    .none {
        color: ${(props) => props.theme.colorLightText};
    }

    .steps {
        display: flex;
        flex-direction: column;
        gap: 0.2em;
    }

    .table-wrap {
        overflow-x: auto;
    }

    table {
        border-collapse: collapse;
        width: 100%;
    }

    th,
    td {
        text-align: left;
        vertical-align: top;
        padding: 0.3em 0.5em;
        border-bottom: 1px solid ${(props) => props.theme.colorLightText}44;
    }

    thead th {
        font-family: ${(props) => props.theme.condensedFontFamily};
        font-weight: normal;
        color: ${(props) => props.theme.colorLightText};
    }

    tbody th {
        white-space: nowrap;
    }

    .entry {
        display: block;
        margin-top: 0.2em;
        color: ${(props) => props.theme.colorLightText};
    }
`;

export const TraceLevel = styled.span<{ theme: Theme; $level: string }>`
    display: inline-block;
    margin-right: 0.3em;
    padding: 0 0.5em;
    border-radius: 1em;
    border: 1px solid
        ${(props) =>
            TRACE_LEVEL_COLORS[props.$level] || props.theme.colorLightText};
    color: ${(props) =>
        TRACE_LEVEL_COLORS[props.$level] || props.theme.colorLightText};
    white-space: nowrap;
    font-size: 0.9em;
`;
