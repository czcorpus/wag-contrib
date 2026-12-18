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
import { List, pipe } from 'cnc-tskit';

import { IAppServices } from '../../../appServices.js';
import {
    findCurrQueryMatch,
    LemmatizationLevel,
    QueryType,
} from '../../../query/index.js';
import {
    TileConf,
    ITileProvider,
    TileComponent,
    TileFactory,
    TileFactoryArgs,
    DEFAULT_ALT_VIEW_ICON,
    ITileReloader,
    AltViewIconProps,
    lemLevelSupport,
} from '../../../page/tile.js';
import { LexCommonModel } from './model.js';
import {
    flattenSourceRequests,
    isLexSource,
    LEX_SOURCES,
    LexApi,
    LexSourceRequest,
} from './api.js';
import { LexSourceApi } from './sourceApi.js';
import { Source } from './types/enums.js';
import { isEasterEggQuery } from './model.js';
import { init as viewInit } from './view.js';
import { DEFAULT_WORDS } from './game/config.js';
import { TermFrequencyApi } from '../../../api/vendor/mquery/termFrequency.js';

export interface LexCommonTileConf extends TileConf {
    apiURL: string;

    /**
     * Sources requested from the lex API, only sources displayed
     * by the dependent tiles should be listed, so the original data sources
     * are not queried needlessly. A nested array is a group of sources
     * in priority order, only the first one available for the variant
     * is requested (it should match `sourcePriority` of the meaning tile).
     * E.g. `["assc", "ijp", ["assc", "ssc", "ijp", "ssjc"]]`
     * All the sources are requested if missing.
     */
    sources?: Array<LexSourceRequest>;

    backlinkConf: Partial<Record<Source, { url: string }>>;

    /**
     * MQuery API URL used to get frequencies of variants
     * missing in the corpus dictionary (e.g. multi-word ones)
     */
    termFrequencyApiURL?: string;

    /**
     * Words floating on the sea of the "slovoskop" easter egg
     * (built-in defaults are used if missing).
     */
    easterEggWords?: Array<string>;

    /**
     * URL returning a JSON array of words for the easter egg, loaded
     * via the data stream (e.g. Frodo's `/dictionary/lex/words`)
     */
    easterEggWordsURL?: string;

    /**
     * If set (> 0), easterEggWordsURL is loaded again every N seconds
     * while the easter egg is shown.
     */
    easterEggRefreshSecs?: number;
}

export class LexCommonTile implements ITileProvider {
    private readonly tileId: number;

    private readonly label: string;

    private readonly dispatcher: IActionDispatcher;

    private readonly appServices: IAppServices;

    private readonly model: LexCommonModel;

    private readonly widthFract: number;

    private readonly lexApi: LexApi;

    private view: TileComponent;

    private readonly dependentTiles: Array<number>;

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
        dependentTiles,
    }: TileFactoryArgs<LexCommonTileConf>) {
        this.tileId = tileId;
        this.dispatcher = dispatcher;
        this.appServices = appServices;
        this.widthFract = widthFract;
        this.dependentTiles = dependentTiles;
        this.configuredLemLevels = conf.lemmatizationLevels || [];
        this.lexApi = new LexApi(conf.apiURL, appServices);

        const initQueryMatch = List.map(findCurrQueryMatch, queryMatches)[0];
        this.model = new LexCommonModel({
            dispatcher,
            appServices,
            tileId,
            dependentTiles,
            lemLevelSupport: this.configuredLemLevels,
            multiWordSupport: this.supportsMultiWordQueries(),
            lexApi: this.lexApi,
            lexSources: conf.sources?.length ? conf.sources : LEX_SOURCES,
            termFrequencyApi: conf.termFrequencyApiURL
                ? new TermFrequencyApi(conf.termFrequencyApiURL)
                : null,
            sourceApi: new LexSourceApi(
                conf.srcInfoURL,
                appServices,
                conf.backlinkConf
            ),
            easterEggWordsURL: conf.easterEggWordsURL,
            easterEggRefreshSecs: conf.easterEggRefreshSecs,
            initState: {
                currQueryMatch: initQueryMatch,
                availQueryMatches: queryMatches[0] || [],
                easterEgg: isEasterEggQuery(initQueryMatch),
                easterEggWords: conf.easterEggWords?.length
                    ? conf.easterEggWords
                    : DEFAULT_WORDS,
            },
        });
        this.view = viewInit(ut, theme, this.model);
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

    getAltViewIcon(): AltViewIconProps {
        return DEFAULT_ALT_VIEW_ICON;
    }

    getReadDataFrom(): number | null {
        return null;
    }

    hideOnNoData(): boolean {
        return true;
    }

    supportsLemmatizationLevel(ll: LemmatizationLevel): boolean {
        return lemLevelSupport(this.configuredLemLevels, ll);
    }

    isSubtileContainer(): boolean {
        return false;
    }
}

export const init: TileFactory<LexCommonTileConf> = {
    sanityCheck: (args) =>
        pipe(
            flattenSourceRequests(args.conf.sources || []),
            List.filter((source) => !isLexSource(source)),
            List.map(
                (source) =>
                    new Error(
                        `${args.conf.tileType}: unknown lex source ${source}, supported: ${LEX_SOURCES.join(', ')}`
                    )
            )
        ),

    create: (args) => new LexCommonTile(args),
};
