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
import { IActionDispatcher } from 'kombo';
import { List } from 'cnc-tskit';

import { IAppServices } from '../../../appServices.js';
import {
    findCurrQueryMatch,
    LemmatizationLevel,
    QueryType,
} from '../../../query/index.js';
import { init as viewInit } from './views.js';
import {
    TileConf,
    ITileProvider,
    TileComponent,
    TileFactory,
    TileFactoryArgs,
    ITileReloader,
    DEFAULT_ALT_VIEW_ICON,
    AltViewIconProps,
    lemLevelSupport,
} from '../../../page/tile.js';
import { LexMeaningModel } from './model.js';
import { Source } from '../lexCommon/types/enums.js';

export type SupportedSource =
    | Source.ASSC
    | Source.IJP
    | Source.SSC
    | Source.SSJC;

export interface LexMeaningTileConf extends TileConf {
    sourcePriority: Array<SupportedSource>;
}

export class LexMeaningTile implements ITileProvider {
    private readonly tileId: number;

    private readonly dispatcher: IActionDispatcher;

    private readonly appServices: IAppServices;

    private readonly model: LexMeaningModel;

    private readonly widthFract: number;

    private readonly label: string;

    private view: TileComponent;

    private readonly readDataFromTile: number;

    private readonly configuredLemLevels: Array<LemmatizationLevel>;

    constructor({
        tileId,
        dispatcher,
        appServices,
        ut,
        theme,
        widthFract,
        conf,
        isBusy,
        queryMatches,
        readDataFromTile,
        dependentTiles,
    }: TileFactoryArgs<LexMeaningTileConf>) {
        this.tileId = tileId;
        this.dispatcher = dispatcher;
        this.appServices = appServices;
        this.widthFract = widthFract;
        this.configuredLemLevels = conf.lemmatizationLevels || [];
        this.readDataFromTile = readDataFromTile;

        this.model = new LexMeaningModel({
            dispatcher,
            appServices,
            tileId,
            readDataFromTile:
                typeof readDataFromTile === 'number' ? readDataFromTile : null,
            dependentTiles,
            lemLevelSupport: this.configuredLemLevels,
            multiWordSupport: this.supportsMultiWordQueries(),
            initState: {
                isBusy: isBusy,
                currQueryMatch: List.map(findCurrQueryMatch, queryMatches)[0],
                sourcePriority: conf.sourcePriority,
                usedSource: conf.sourcePriority[0] || Source.ASSC,
                data: {
                    [Source.ASSC]: [],
                    [Source.IJP]: [],
                    [Source.SSC]: [],
                    [Source.SSJC]: [],
                },
                sourceErrors: {
                    [Source.ASSC]: [],
                    [Source.IJP]: [],
                    [Source.SSC]: [],
                    [Source.SSJC]: [],
                },
                error: null,
                backlink: null,
            },
        });
        this.label = appServices.importExternalMessage(
            conf.label || 'lex_meaning__main_label'
        );
        this.view = viewInit(this.dispatcher, ut, theme, this.model);
    }

    getIdent(): number {
        return this.tileId;
    }

    getLabel(): string {
        return this.label;
    }

    getView(): TileComponent {
        return this.view;
    }

    getSourceInfoComponent(): null {
        return null;
    }

    supportsQueryType(
        qt: QueryType,
        domain1: string,
        domain2?: string
    ): boolean {
        return qt === 'single';
    }

    disable(): void {
        this.model.waitForAction({}, (_, syncData) => syncData);
    }

    getWidthFract(): number {
        return this.widthFract;
    }

    supportsTweakMode(): boolean {
        return false;
    }

    supportsAltView(): boolean {
        return false;
    }

    supportsSVGFigureSave(): boolean {
        return false;
    }

    getAltViewIcon(): AltViewIconProps {
        return DEFAULT_ALT_VIEW_ICON;
    }

    registerReloadModel(model: ITileReloader): boolean {
        model.registerModel(this, this.model);
        return true;
    }

    getBlockingTiles(): Array<number> {
        return [];
    }

    supportsMultiWordQueries(): boolean {
        return true;
    }

    getIssueReportingUrl(): null {
        return null;
    }

    getReadDataFrom(): number | null {
        return this.readDataFromTile;
    }

    hideOnNoData(): boolean {
        return false;
    }

    supportsLemmatizationLevel(ll: LemmatizationLevel): boolean {
        return lemLevelSupport(this.configuredLemLevels, ll);
    }

    isSubtileContainer(): boolean {
        return true;
    }
}

export const init: TileFactory<LexMeaningTileConf> = {
    sanityCheck: (args) => [],

    create: (args) => new LexMeaningTile(args),
};
