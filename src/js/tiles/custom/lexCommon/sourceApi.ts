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

import { Observable, of as rxOf } from 'rxjs';
import { IApiServices } from '../../../appServices.js';
import { SourceDetails } from '../../../types.js';
import { IDataStreaming } from '../../../page/streaming.js';
import { CorpusInfoAPI } from '../../../api/vendor/mquery/corpusInfo.js';
import { isValidSource, Source } from './types/enums.js';
import { getValidIjpId, isValidIjpId } from './api.js';
import { getSourceDetails } from './sources.js';

/**
 * Information about lexical sources: descriptions
 * (dictionaries from the catalog, corpora from MQuery)
 * and backlinks to the original sources.
 */
export class LexSourceApi {
    private readonly apiServices: IApiServices;

    private readonly corpusInfoApi: CorpusInfoAPI;

    private readonly backlinkConf: Partial<Record<Source, { url: string }>>;

    constructor(
        srcInfoURL: string,
        apiServices: IApiServices,
        backlinkConf: Partial<Record<Source, { url: string }>>
    ) {
        this.apiServices = apiServices;
        this.corpusInfoApi = new CorpusInfoAPI(srcInfoURL, apiServices);
        this.backlinkConf = backlinkConf;
    }

    getSourceDescription(
        streaming: IDataStreaming,
        tileId: number,
        lang: string,
        source: string
    ): Observable<SourceDetails> {
        if (!isValidSource(source)) {
            return this.corpusInfoApi.call(streaming, tileId, 0, {
                corpname: source,
                lang,
            });
        }
        return rxOf(
            getSourceDetails(this.apiServices, tileId, source) || {
                tileId,
                title: this.apiServices.importExternalMessage({
                    'cs-CZ': `Neznámý zdroj "${source}"`,
                    'en-US': `Unknown source "${source}"`,
                }),
                description: this.apiServices.importExternalMessage({
                    'cs-CZ': 'Informace o zdroji nejsou dostupné.',
                    'en-US': 'Information about the source is not available.',
                }),
                author: '',
                href: null,
            }
        );
    }

    isBacklinkSupported(source: Source): boolean {
        return !!this.backlinkConf[source];
    }

    getBacklinkURL(source: Source, id: string): URL {
        if (source === Source.IJP && !isValidIjpId(id)) {
            id = getValidIjpId(id);
        }
        return new URL(
            this.backlinkConf[source].url.replace(
                '{id}',
                encodeURIComponent(id)
            )
        );
    }
}
