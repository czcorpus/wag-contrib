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

import { IApiServices } from '../../../appServices.js';
import { SourceDetails } from '../../../types.js';
import { Source } from './types/enums.js';

/**
 * Texts by language; 'cs-CZ' is required and serves
 * as a fallback for missing translations.
 */
export type LocalizedText = { 'cs-CZ': string; [lang: string]: string };

export interface SourceDescriptor {
    title: LocalizedText;
    description: LocalizedText;
    author: string;
    href: string | null;
}

const UJC = 'Ústav pro jazyk český AV ČR';

export const SOURCES: Partial<Record<Source, SourceDescriptor>> = {
    [Source.ASSC]: {
        title: {
            'cs-CZ': 'Akademický slovník současné češtiny',
        },
        description: {
            'cs-CZ':
                'Původní webová aplikace vznikla v rámci grantového projektu Programu aplikovaného výzkumu a vývoje národní a kulturní identity (NAKI) Ministerstva kultury ČR – Nová cesta k modernímu jednojazyčnému výkladovému slovníku současné češtiny (DF13P01OVV011). Její nová verze je rozvíjena a financována z institucionálních prostředků Ústavu pro jazyk český AV ČR, v. v. i.',
        },
        author: UJC,
        href: 'https://slovnikcestiny.cz/o_slovniku.php',
    },

    [Source.IJP]: {
        title: {
            'cs-CZ': 'Internetová jazyková příručka',
        },
        description: {
            'cs-CZ':
                'Internetová jazyková příručka (IJP) vznikla a byla rozvíjena s podporou projektu Jazyková poradna na internetu, č. 1ET200610406, řešeného v letech 2004–2008, a projektů MŠMT LINDAT/CLARIN (LM2010013, 2013–2015; LM2015071, 2016–2019) a LINDAT/CLARIAH-CZ (LM2018101, 2020–2022; LM2023062, 2023–2026). Jde o první jazykovou pomůcku svého druhu. Výhodou IJP je, že může být neustále rozšiřována, zpřesňována a doplňována o nové výrazy. Od roku 2019 jsou data IJP využívána v rámci projektu TA ČR Webový pravopisný, gramatický a typografický korektor pro český jazyk, č. TL02000146.',
        },
        author: UJC,
        href: 'https://prirucka.ujc.cas.cz/?id=_about',
    },

    [Source.DJD]: {
        title: {
            'cs-CZ': 'Jazyková poradna',
        },
        description: {
            'cs-CZ':
                'Jazyková poradna Ústavu pro jazyk český je jediným bohemistickým pracovištěm v České republice poskytujícím soustavné jazykové poradenství a jazykové expertizy nejrůznějším uživatelům češtiny.',
        },
        author: UJC,
        href: 'https://ujc.cas.cz/cs/jazykova-poradna/',
    },

    [Source.SSC]: {
        title: {
            'cs-CZ': 'Slovník spisovné češtiny pro školu a veřejnost',
        },
        description: {
            'cs-CZ':
                'Slovník spisovné češtiny pro školu a veřejnost, zkratka SSČ, je normativní výkladový slovník českého jazyka zpracovaný a průběžně aktualizovaný Ústavem pro jazyk český Akademie věd České republiky a vydávaný nakladatelstvím Academia. Slovník zahrnuje téměř 50 000 hesel současné češtiny.',
        },
        author: UJC,
        href: null,
    },

    [Source.SSJC]: {
        title: {
            'cs-CZ': 'Slovník spisovného jazyka českého (1960–1971)',
        },
        description: {
            'cs-CZ':
                'Slovník spisovného jazyka českého vycházel knižně v letech 1960–1971 a obsahuje 197 200 hesel české slovní zásoby s jejich výklady a typickými příklady užití. Ústav pro jazyk český AV ČR v roce 2011 zveřejnil jeho digitalizovanou podobu.',
        },
        author: UJC,
        href: 'https://ujc.cas.cz/cs/elektronicke-slovniky-a-zdroje/slovnik-spisovneho-jazyka-ceskeho-1960-1971/',
    },

    [Source.PSJC]: {
        title: {
            'cs-CZ': 'Příruční slovník jazyka českého (1935–1957)',
        },
        description: {
            'cs-CZ':
                'Příruční slovník jazyka českého je výkladovým slovníkem velkého rozsahu, čítá 8 dílů v 9 svazcích a dodatky, které nakonec nikdy nevyšly. Vznikal v letech 1935–1957. Nejedná se o slovník kodifikační, ale o vědecký deskriptivní (popisný) slovník, který se zaměřoval na upevnění spisovné slovní zásoby. Slovník přinášel oproti svým předchůdcům dokonalejší lexikografický popis slovní zásoby; zachycoval polysémii hesla, obsahoval propracovanější definici významu, další podstatnou částí hesla byly doklady uváděné formou citátů (proto bývá někdy PSJČ nazýván slovníkem citátovým). Snaha o ujasnění hranic mezi spisovností a nespisovností přispěla také k tomu, že přinesl i první významný pokus o stylistické hodnocení lexikálních jednotek. Digitalizovaná podoba Příručního slovníku jazyka českého byla zpřístupněna v roce 2007.',
        },
        author: UJC,
        href: 'https://ujc.cas.cz/cs/elektronicke-slovniky-a-zdroje/prirucni-slovnik-jazyka-ceskeho-1935-1957/',
    },

    [Source.CES]: {
        title: {
            'cs-CZ':
                'Jiří Rejzek: Český etymologický slovník, 2. vydání. Leda: Praha 2015.',
        },
        description: {
            'cs-CZ':
                'Nejnovější etymologický slovník českého jazyka přináší více než 11 000 základních hesel zaměřených jak na běžnou slovní zásobu, tak na slova nově přejatá i nespisovná, přibližně 21 000 odvozených slov a téměř 64 000 odkazů na slova jiných jazyků, přehled nejdůležitějších hláskových změn od indoevropského prajazyka až k češtině a příbuzenskou klasifikaci jazyků celého světa.',
        },
        author: 'Jiří Rejzek: Český etymologický slovník, 2. vydání. Leda: Praha 2015.',
        href: 'https://leda.cz/Titul-detailni-info.php?i=623',
    },
};

function localize(apiServices: IApiServices, text: LocalizedText): string {
    return apiServices.importExternalMessage({
        'en-US': text['cs-CZ'],
        ...text,
    });
}

/**
 * Returns details of a source from the catalog
 * (or null if the source is not described there).
 */
export function getSourceDetails(
    apiServices: IApiServices,
    tileId: number,
    source: Source
): SourceDetails | null {
    const desc = SOURCES[source];
    if (!desc) {
        return null;
    }
    return {
        tileId,
        title: localize(apiServices, desc.title),
        description: localize(apiServices, desc.description),
        author: desc.author,
        href: desc.href,
    };
}
