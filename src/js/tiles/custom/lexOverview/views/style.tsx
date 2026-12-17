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

import { Theme } from '../../../../page/theme.js';
import { styled } from 'styled-components';
import { LexTileBase } from '../../lexCommon/style.js';
import { getLexTheme } from '../../lexCommon/theme.js';
import { Source } from '../../lexCommon/types/enums.js';

export const LexOverviewTileView = styled(LexTileBase)`
    display: flex;
    flex-direction: column;
    justify-content: space-between;
`;

export const NoContent = styled.div<{ theme: Theme }>`
    text-align: center;
    font-size: 2.5em;
    margin: 1em 0;
    color: ${(props) => props.theme.colorDefaultText};
    opacity: 0.8;
`;

export const DataTable = styled.table<{ theme: Theme }>`
    width: 100%;
    border-collapse: separate;
    border-spacing: 2px;

    .tableKey {
        width: 0.1%;
        white-space: nowrap;
        text-align: right;
        font-weight: 400;
        font-size: 0.8em;

        &.wrap {
            white-space: wrap;
        }
    }

    .tableValue {
        width: 100%;

        .comment {
            font-size: 0.8em;
        }
    }

    th {
        font-weight: 400;
        font-size: 0.8em;
    }

    td,
    th {
        padding: 0.2em 0.5em;
        background-color: ${(props) => getLexTheme(props.theme).overlayColor};
        border-radius: ${(props) =>
            getLexTheme(props.theme).overlayBorderRadius};
        text-align: center;
        vertical-align: middle;
    }
`;

export const Header = styled.div<{
    theme: Theme;
    $width?: string;
}>`
    h2 {
        width: 100%;
        margin: 0;
    }

    .variant-grid {
        display: flex;
        flex-direction: row;
        flex-wrap: wrap;
        margin-top: 1em;

        border-radius: ${(props) =>
            getLexTheme(props.theme).subtileBorderRadius};
        border: 1px solid
            ${(props) => getLexTheme(props.theme).variantButtonColor};
        overflow: hidden;

        .variant {
            flex: 1;
            flex-basis: ${(props) => props.$width || 'auto'};
            margin: 0 -1px -1px 0;
            padding: 0.2em 1em;
            white-space: nowrap;
            text-align: center;
            border-right: 1px solid
                ${(props) => getLexTheme(props.theme).variantButtonColor};
            border-bottom: 1px solid
                ${(props) => getLexTheme(props.theme).variantButtonColor};

            .morphology {
                font-size: 0.8em;
                font-style: italic;
            }

            .plurality {
                font-size: 0.6em;
                font-style: bold;
            }
        }

        .selected {
            background-color: ${(props) =>
                getLexTheme(props.theme).variantButtonColor};
            cursor: default;
        }

        .variant:not(.selected) {
            cursor: pointer;
        }

        .variant:not(.selected):hover {
            background-color: ${(props) =>
                getLexTheme(props.theme).variantButtonColor}44;
        }
    }

    .variant-grid.deferred-variants {
        border: 1px solid
            ${(props) => getLexTheme(props.theme).sourceColors[Source.Corpus]};

        .variant {
            border-right: 1px solid
                ${(props) =>
                    getLexTheme(props.theme).sourceColors[Source.Corpus]};
            border-bottom: 1px solid
                ${(props) =>
                    getLexTheme(props.theme).sourceColors[Source.Corpus]};
        }

        .selected {
            background-color: ${(props) =>
                getLexTheme(props.theme).sourceColors[Source.Corpus]};
        }

        .variant:not(.selected):hover {
            background-color: ${(props) =>
                getLexTheme(props.theme).sourceColors[Source.Corpus]}44;
        }
    }

    .variant-grid ~ .variant-grid {
        margin-top: 0.5em;
    }
`;

export const PlayerIcon = styled.a<{
    theme: Theme;
    $crStaticUrl: (file: string) => string;
}>`
    display: inline-block;
    vertical-align: middle;
    margin-left: 1em;
    margin-bottom: 0.1em;
    cursor: pointer;

    width: 1.5em;
    height: 1.5em;
    mask-image: url(${(props) => props.$crStaticUrl('audio-3w.svg')});
    mask-repeat: no-repeat;
    mask-position: center;
    mask-size: contain;
    background-color: ${(props) => props.theme.colorDefaultText};

    &:hover {
        background-color: ${(props) => props.theme.colorLightText};
    }

    &.animate {
        animation: playAnimation 1s steps(4) infinite;

        @keyframes playAnimation {
            0% {
                mask-image: url(${(props) =>
                    props.$crStaticUrl('audio-0w.svg')});
            }
            25% {
                mask-image: url(${(props) =>
                    props.$crStaticUrl('audio-1w.svg')});
            }
            50% {
                mask-image: url(${(props) =>
                    props.$crStaticUrl('audio-2w.svg')});
            }
            75% {
                mask-image: url(${(props) =>
                    props.$crStaticUrl('audio-3w.svg')});
            }
            100% {
                mask-image: url(${(props) =>
                    props.$crStaticUrl('audio-0w.svg')});
            }
        }
    }
`;
