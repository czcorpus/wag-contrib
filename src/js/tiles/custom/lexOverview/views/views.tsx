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

import { IActionDispatcher, ViewUtils, useModel } from 'kombo';
import * as React from 'react';
import { Theme } from '../../../../page/theme.js';
import {
    CoreTileComponentProps,
    TileComponent,
} from '../../../../page/tile.js';
import { GlobalComponents } from '../../../../views/common/index.js';
import { Actions as GlobalActions } from '../../../../models/actions.js';
import { LexOverviewModel } from '../model.js';
import { init as initAsscViews } from './assc/views.js';
import { init as initIjpViews } from './ijp/views.js';
import { init as initCorpusViews } from './corpus/views.js';
import * as S from './style.js';
import { List, pipe, tuple } from 'cnc-tskit';
import { initLexComponents } from '../../lexCommon/components.js';
import { LexItem, LexKey, LexID } from '../../lexCommon/types/dictionary.js';
import {
    buildSubtiles,
    SubtileFooter,
    SubtileRowSpec,
} from '../../lexCommon/subtileBuilder.js';
import { Plurality, Source, Uninflected } from '../../lexCommon/types/enums.js';
import { VariantData } from '../../lexCommon/types/assc.js';
import { Actions } from '../actions.js';
import { SystemMessageType } from '../../../../types.js';
import {
    getErrorMessage,
    isAsscData,
    isLexData,
    isLexError,
    isValidIjpId,
} from '../../lexCommon/api.js';

export function init(
    dispatcher: IActionDispatcher,
    ut: ViewUtils<GlobalComponents>,
    theme: Theme,
    model: LexOverviewModel
): TileComponent {
    const globalComponents = ut.getComponents();
    const lexComponents = initLexComponents(dispatcher, ut);
    const asscViews = initAsscViews(dispatcher, ut);
    const ijpViews = initIjpViews(dispatcher, ut);
    const corpusViews = initCorpusViews(dispatcher, ut);

    const samePos = (sourceData: Array<LexID>): boolean => {
        if (sourceData.length === 0) {
            return true;
        }
        const firstPos = sourceData[0].key.pos;
        return sourceData.every((item) => item.key.pos === firstPos);
    };

    const translatePoSFromSource = (sourceData: Array<LexID>) => {
        const posList = pipe(
            sourceData,
            List.reduce((acc, v, i) => List.addUnique(v.key.pos, acc), []),
            List.map((v) => ut.translate(`lex_common__pos_${v}`))
        );
        return posList.join(', ');
    };

    const translateMorfology = (
        lexKey: LexKey,
        renderPos: boolean,
        renderSpecifier: boolean,
        short: boolean
    ) => {
        const parts = [];
        if (renderPos) {
            parts.push(
                short
                    ? ut.translate(`lex_common__pos_short_${lexKey.pos}`)
                    : ut.translate(`lex_common__pos_${lexKey.pos}`)
            );
        }
        if (renderSpecifier) {
            if (lexKey.gender) {
                parts.push(
                    short
                        ? ut.translate(
                              `lex_common__gender_short_${lexKey.gender}`
                          )
                        : ut.translate(`lex_common__gender_${lexKey.gender}`)
                );
            } else if (lexKey.aspect) {
                parts.push(
                    short
                        ? ut.translate(
                              `lex_common__aspect_short_${lexKey.aspect}`
                          )
                        : ut.translate(`lex_common__aspect_${lexKey.aspect}`)
                );
            }
        }
        return parts.join(' ');
    };

    const translatePlurality = (lexKey: LexKey, short: boolean) => {
        switch (lexKey.plurality) {
            case Plurality.PLURAL:
                return ut.translate(
                    `lex_common__plurality${short ? '_short' : ''}_plural`
                );
            case Plurality.ALWAYS:
                return ut.translate(
                    `lex_common__plurality${short ? '_short' : ''}_always`
                );
            case Plurality.USUALLY:
                return ut.translate(
                    `lex_common__plurality${short ? '_short' : ''}_usually`
                );
            case Plurality.ONLY:
                return ut.translate(
                    `lex_common__plurality${short ? '_short' : ''}_only`
                );
            default:
                return '';
        }
    };

    // -------------------- <LexOverviewHeader /> -----------------------------------------------

    const LexOverviewHeader: React.FC<{
        tileId: number;
        selectedVariantIdx: number;
        variants: Array<LexItem>;
        handleVariantChange: (variantIdx: number) => void;
    }> = (props) => {
        let groups = pipe(
            props.variants,
            List.map((v, i) => tuple(i, v)),
            List.groupBy((v) => `${v[1].group}`)
        );
        if (
            (List.size(groups) < 2 ||
                List.every(([_, group]) => List.size(group) < 2, groups)) &&
            List.every(([_, group]) => !group[0][1].isDeferred, groups)
        ) {
            groups = [
                [
                    '1',
                    pipe(
                        props.variants,
                        List.map((v, i) => tuple(i, v))
                    ),
                ],
            ];
        }

        const renderVariant = (
            key: number,
            lexKey: LexKey,
            renderPos: boolean,
            renderSpecifier: boolean,
            clickHandler?: () => void
        ) => {
            const info = [];
            if (renderPos || renderSpecifier) {
                info.push(
                    translateMorfology(lexKey, renderPos, renderSpecifier, true)
                );
            }
            if (lexKey.uninflected === Uninflected.TRUE) {
                info.push(ut.translate('lex_common__uninflected_short'));
            }
            return (
                <h4
                    key={key}
                    className={'variant' + (clickHandler ? '' : ' selected')}
                    onClick={clickHandler ? clickHandler : null}
                >
                    {lexKey.plurality !== Plurality.NONE &&
                    lexKey.plurality !== Plurality.UNKNOWN ? (
                        <span className="plurality">
                            {translatePlurality(lexKey, true)}{' '}
                        </span>
                    ) : null}
                    <span>
                        {lexKey.lemma}
                        {!List.empty(info) ? (
                            <span className="morphology">
                                {' '}
                                ({info.join(' ')})
                            </span>
                        ) : null}
                    </span>
                </h4>
            );
        };

        const sameLemmaNotPosExists = (key: LexKey) => {
            return (
                List.findIndex(
                    (v, i) =>
                        v.key.lemma === key.lemma && v.key.pos !== key.pos,
                    props.variants
                ) !== -1
            );
        };

        const sameLemmaAndPosNotSpecifierExists = (key: LexKey) => {
            return (
                List.findIndex(
                    (v, i) =>
                        v.key.lemma === key.lemma &&
                        v.key.pos === key.pos &&
                        (v.key.gender !== key.gender ||
                            v.key.aspect !== key.aspect),
                    props.variants
                ) !== -1
            );
        };

        const someHomonymyExists = () => {
            for (const v of props.variants) {
                if (sameLemmaNotPosExists(v.key)) {
                    return true;
                }
            }
            return false;
        };

        const itemWidth =
            List.size(groups) === 1 && List.size(props.variants) === 4
                ? '35%'
                : undefined;
        const displayGrid =
            List.size(props.variants) > 1 ||
            (props.variants[0].key.plurality !== Plurality.NONE &&
                props.variants[0].key.plurality !== Plurality.UNKNOWN &&
                props.variants[0].key.plurality !== undefined);
        return (
            <S.Header $width={itemWidth}>
                <h2>{props.variants[props.selectedVariantIdx].key.lemma}</h2>
                {displayGrid
                    ? List.map(
                          ([groupId, group]) => (
                              <div
                                  key={groupId}
                                  className={
                                      'variant-grid' +
                                      (group[0][1].isDeferred
                                          ? ' deferred-variants'
                                          : '')
                                  }
                              >
                                  {pipe(
                                      group,
                                      List.map(([variantIdx, variant], i) =>
                                          renderVariant(
                                              variantIdx,
                                              variant.key,
                                              someHomonymyExists(),
                                              sameLemmaAndPosNotSpecifierExists(
                                                  variant.key
                                              ),
                                              variantIdx !==
                                                  props.selectedVariantIdx
                                                  ? () =>
                                                        props.handleVariantChange(
                                                            variantIdx
                                                        )
                                                  : undefined
                                          )
                                      )
                                  )}
                              </div>
                          ),
                          groups
                      )
                    : null}
            </S.Header>
        );
    };

    // ------------------------- <PlayerIcon /> -------------------------------

    const PlayerIcon: React.FC<{
        tileId: number;
        audioLink: string;
        isPlaying: boolean;
    }> = (props) => {
        const handleClick = () => {
            dispatcher.dispatch(Actions.PlayAudio, {
                tileId: props.tileId,
                link: props.audioLink,
            });
        };

        return (
            <S.PlayerIcon
                $crStaticUrl={ut.createStaticUrl}
                onClick={handleClick}
                className={props.isPlaying ? 'animate' : ''}
            />
        );
    };

    // -------------------- rows -----------------------------------------------

    const posRow = (
        variant: LexItem,
        corpname: string
    ): SubtileRowSpec | null => {
        if (!variant.posSource || variant.posSource === Source.Empty) {
            return null;
        }
        const posData = variant.sources?.[variant.posSource] || [];
        return {
            key: 'pos',
            footer: {
                source: variant.posSource,
                corpname:
                    variant.posSource === Source.Corpus ? corpname : undefined,
            },
            label: ut.translate('lex_overview__overview_part_of_speech'),
            value: samePos(posData)
                ? translateMorfology(
                      List.empty(posData) ? variant.key : posData[0].key,
                      true,
                      true,
                      false
                  )
                : translatePoSFromSource(posData),
        };
    };

    // deferred variants are either corpus-only or archaic (from an older dictionary),
    // the note shares footer with the PoS row, so both are in the same subtile
    const deferredNoteRow = (
        variant: LexItem,
        footer: SubtileFooter
    ): SubtileRowSpec | null =>
        variant.isDeferred
            ? {
                  key: 'deferredNote',
                  footer,
                  label: ut.translate('lex_overview__note'),
                  value: ut.translate(
                      variant.variantSource === Source.Corpus
                          ? 'lex_overview__deferred_corpus_variant'
                          : 'lex_overview__deferred_archaic_variant'
                  ),
              }
            : null;

    const pronunciationRow = (
        tileId: number,
        source: Source,
        pronunciation: string | undefined,
        audioLink: string | undefined,
        playingAudio: boolean
    ): SubtileRowSpec | null =>
        pronunciation
            ? {
                  key: 'pronunciation',
                  footer: { source },
                  label: ut.translate('lex_overview__overview_pronunciation'),
                  value: (
                      <span className="value">
                          {pronunciation}
                          {audioLink ? (
                              <PlayerIcon
                                  tileId={tileId}
                                  audioLink={audioLink}
                                  isPlaying={playingAudio}
                              />
                          ) : null}
                      </span>
                  ),
              }
            : null;

    const originRow = (variantData: VariantData): SubtileRowSpec | null => {
        if (!variantData?.origin) {
            return null;
        }
        const scrollToEtymology = (e) => {
            e.preventDefault();
            const targetId = '#tile-15';
            const targetElem = document.querySelector('#tile-15');
            if (targetElem) {
                targetElem.scrollIntoView({ behavior: 'smooth' });
                history.pushState(null, null, targetId);
            }
        };
        return {
            key: 'origin',
            footer: {
                source: Source.ASSC,
                more:
                    variantData.key === 'banka'
                        ? {
                              label:
                                  '-> ' +
                                  ut.translate('lex_common__section_history'),
                              onclick: scrollToEtymology,
                          }
                        : undefined,
            },
            label: ut.translate('lex_overview__origin'),
            value: variantData.origin,
        };
    };

    // -------------------- <LexOverviewTileView /> -----------------------------------------------

    const LexOverviewTileView: React.FC<CoreTileComponentProps> = (props) => {
        const state = useModel(model);
        const selectedQueryMatch =
            state.availQueryMatches[state.selectedVariantIdx];
        const selectedVariant = state.variants[state.selectedVariantIdx]
            ? state.variants[state.selectedVariantIdx]
            : ({
                  key: {
                      lemma: selectedQueryMatch.lemma,
                      pos: selectedQueryMatch.pos[0].value,
                  },
                  posSource: Source.Corpus,
                  variantSource: Source.Corpus,
                  isDeferred: true,
              } as LexItem);

        const ijpHasForms = isLexData(state.sourceData.ijp, Source.IJP)
            ? !!state.sourceData.ijp.data.grammarCase ||
              !!state.sourceData.ijp.data.conjugation ||
              !!state.sourceData.ijp.data.comparison
            : false;

        const ijpId = selectedVariant.sources?.[Source.IJP]?.[0]?.id;
        const ijpRefId = ijpId && !isValidIjpId(ijpId) ? ijpId : undefined;

        let pronunciation: string;
        let audioLink: string;
        let asscVariantData: VariantData;
        switch (selectedVariant.variantSource) {
            case Source.ASSC:
                if (
                    isAsscData(state.sourceData.assc) &&
                    !List.empty(state.sourceData.assc.data)
                ) {
                    asscVariantData =
                        state.sourceData.assc.data[
                            selectedVariant.sources[Source.ASSC][0].groupOrder
                        ];
                    // selected variant may not be in detailed data, for example "hranolky" is only mentioned in hranolka/hranolek
                    if (asscVariantData !== undefined) {
                        pronunciation = asscVariantData.pronunciation;
                        audioLink = asscVariantData.audioFile;
                    } else {
                        console.warn(
                            `Selected variant ${selectedVariant.key.lemma} ${selectedVariant.key.pos} not found in ASSC data`
                        );
                    }
                }
                break;

            case Source.IJP:
                if (
                    isLexData(state.sourceData.ijp, Source.IJP) &&
                    state.sourceData.ijp.data
                ) {
                    pronunciation = state.sourceData.ijp.data.pronunciation;
                }
                break;
        }
        const asscHasForms =
            asscVariantData && !List.empty(asscVariantData.forms);

        const handleVariantChange = (variantIdx: number) => {
            dispatcher.dispatch<typeof GlobalActions.UpdateQueryMatches>({
                name: GlobalActions.UpdateQueryMatches.name,
                payload: {
                    newQueryMatches: [
                        {
                            ...state.availQueryMatches[variantIdx],
                            isCurrent: true,
                        },
                    ],
                },
            });
        };

        // corpus variants are derived from a dictionary sublemma via its parent lemma,
        // they carry the sublemma's dictionary sources (for the meaning tile), but
        // the dictionary overview data do not correspond to them
        const isCorpusVariant = selectedVariant.variantSource === Source.Corpus;
        const corpusFreq =
            selectedQueryMatch?.abs > 0
                ? selectedQueryMatch
                : state.termFrequency;
        const corpusRows =
            corpusFreq?.abs > 0
                ? corpusViews.rows(state.referenceCorpus, corpusFreq.ipm)
                : [];

        const variantPosRow =
            !isCorpusVariant || selectedVariant.posSource === Source.Corpus
                ? posRow(selectedVariant, state.referenceCorpus)
                : null;
        const noteRow = deferredNoteRow(
            selectedVariant,
            variantPosRow?.footer ?? {
                source: selectedVariant.variantSource,
                corpname: isCorpusVariant ? state.referenceCorpus : undefined,
            }
        );

        const groups = isCorpusVariant
            ? [
                  ...buildSubtiles([noteRow, variantPosRow]),
                  ...buildSubtiles(corpusRows),
              ]
            : [
                  ...buildSubtiles([
                      noteRow,
                      variantPosRow,
                      pronunciationRow(
                          props.tileId,
                          selectedVariant.variantSource,
                          pronunciation,
                          audioLink,
                          state.playingAudio
                      ),
                  ]),
                  ...buildSubtiles([
                      ...(isLexData(state.sourceData.ijp, Source.IJP) &&
                      !ijpRefId
                          ? ijpViews.rows(state.sourceData.ijp.data)
                          : []),
                      ijpRefId
                          ? ijpViews.referenceRow(
                                ijpRefId,
                                state.variants,
                                handleVariantChange,
                                asscHasForms
                            )
                          : null,
                      !state.isBusy && !ijpHasForms && asscHasForms
                          ? asscViews.formsRow(asscVariantData)
                          : null,
                      ...corpusRows,
                      originRow(asscVariantData),
                  ]),
              ];

        const errors = pipe(
            isCorpusVariant
                ? []
                : [state.sourceData.assc, state.sourceData.ijp],
            List.filter((v) => isLexError(v)),
            List.map((v, i) => (
                <lexComponents.MessageSubtile
                    key={i}
                    systemMessageType={SystemMessageType.ERROR}
                >
                    {getErrorMessage(v, (key, args) => ut.translate(key, args))}
                </lexComponents.MessageSubtile>
            ))
        );

        return (
            <globalComponents.TileWrapper
                tileId={props.tileId}
                isBusy={state.isBusy}
                error={state.error}
                hasData={true} // this tile will always have some data
                supportsTileReload={props.supportsReloadOnError}
                isSubtileContainer={props.isSubtileContainer}
                issueReportingUrl={props.issueReportingUrl}
            >
                <S.LexOverviewTileView>
                    <LexOverviewHeader
                        tileId={props.tileId}
                        selectedVariantIdx={state.selectedVariantIdx}
                        variants={state.variants}
                        handleVariantChange={handleVariantChange}
                    />

                    <lexComponents.SubtileGroups
                        tileId={props.tileId}
                        groups={groups}
                    />
                    {errors}
                    {!state.isBusy &&
                    List.empty(groups) &&
                    List.empty(errors) ? (
                        <S.NoContent>¯\_(ツ)_/¯</S.NoContent>
                    ) : null}
                </S.LexOverviewTileView>
            </globalComponents.TileWrapper>
        );
    };

    return LexOverviewTileView;
}
