/**
 * @author 黄斌杰
 * @date 2026-12-03
 * @description Project the App input envelope through native UTF-16 edits.
 */
import type {
  InlineStyle,
  StyledText,
  TextAnnotation,
  TextEdit,
} from 'react-native-inline-text';

import { EDITOR_LINK_STYLE } from '../../constants';
import { isDefaultTextColor, toNativeColor } from '../../utils/colors';
import { DEFAULT_EDITOR_TEXT_STYLE } from './constants';
import type {
  EditorInputDocument,
  EditorTextElementStyles,
  InlineTextDocumentChange,
} from './inlineTextInputTypes';
import { normalizeTextRuns, splitRunsAroundRange } from './text-runs';
import type {
  EditorTextLinkDraft,
  EditorTextRun,
  EditorTextSelectionRange,
  EditorTextStyle,
} from './types';

const INLINE_STYLE_DEFAULTS: EditorTextStyle = {
  ...DEFAULT_EDITOR_TEXT_STYLE,
  fontSize: undefined,
  lineHeight: undefined,
};

type InlinePath = string[];
type LinkIdentity = [key: string | null, url: string, explicitColor: boolean];
type TokenIdentity = [token: string, occurrence: number];

function hasLinkColorOverride(run: EditorTextRun): boolean {
  // A decoded run may carry the block's default text color.
  return (
    run.style.color !== undefined &&
    (run.colorExplicit === true || !isDefaultTextColor(run.style.color))
  );
}

export function projectInputStyle(
  run: EditorTextRun,
  linkStyle: EditorTextElementStyles['a'] = EDITOR_LINK_STYLE,
  defaultFamily?: EditorTextStyle['fontFamily'],
): InlineStyle {
  const {
    bold,
    italic,
    underline,
    strikethrough,
    subscript,
    superscript,
    fontSize,
    fontWeight,
    fontFamily,
    letterSpacing,
    backgroundColor,
  } = run.style;
  const color = toNativeColor(
    run.link && !hasLinkColorOverride(run) ? linkStyle?.color : run.style.color,
  );
  const background = toNativeColor(backgroundColor);
  return {
    bold,
    italic,
    underline:
      underline ||
      Boolean(run.link && linkStyle?.textDecorationLine === 'underline'),
    strikethrough,
    ...(subscript && { subscript }),
    ...(superscript && { superscript }),
    ...(color !== undefined && { color }),
    ...(background !== undefined && { backgroundColor: background }),
    ...(fontSize !== undefined && { fontSize }),
    ...(fontWeight !== undefined && { fontWeight }),
    ...(fontFamily !== defaultFamily &&
      fontFamily !== 'system' && { fontFamily }),
    ...(letterSpacing !== undefined && { letterSpacing }),
  };
}

export function projectInputContent(
  document: Pick<EditorInputDocument, 'text' | 'runs'>,
  linkStyle?: EditorTextElementStyles['a'],
  defaultFamily?: EditorTextStyle['fontFamily'],
): StyledText {
  const styles: StyledText['styles'][number][] = [];
  const annotations: TextAnnotation[] = [];
  let end = 0;
  for (const run of document.runs) {
    if (!run.text) continue;
    const start = end;
    end += run.text.length;
    const range = { start, end };
    const path = run.inlineContainers?.map(wrapper => wrapper.key) ?? [];
    styles.push({
      range,
      style: projectInputStyle(run, linkStyle, defaultFamily),
    });
    if (path.length) {
      annotations.push({ id: JSON.stringify(path), kind: 'identity', range });
    }
    if (run.link) {
      const identity: LinkIdentity = [
        run.link.key ?? null,
        run.link.url,
        hasLinkColorOverride(run),
      ];
      annotations.push({ id: JSON.stringify(identity), kind: 'link', range });
    }
    if (run.protectedToken) {
      const identity: TokenIdentity = [run.protectedToken, start];
      annotations.push({ id: JSON.stringify(identity), kind: 'atomic', range });
    }
  }
  return { text: document.text, styles, annotations };
}

function getInputMetadata(knownRuns: readonly EditorTextRun[]) {
  const contextLinks = new Map<string, EditorTextLinkDraft>();
  const contextPaths = new Map<
    string,
    NonNullable<EditorTextRun['inlineContainers']>[number]
  >();
  for (const run of knownRuns) {
    if (run.link?.key) contextLinks.set(run.link.key, run.link);
    for (const wrapper of run.inlineContainers ?? []) {
      contextPaths.set(wrapper.key, wrapper);
    }
  }
  return { contextLinks, contextPaths };
}

function getInsertedRuns(
  content: StyledText,
  { contextLinks, contextPaths }: ReturnType<typeof getInputMetadata>,
  linkStyle: EditorTextElementStyles['a'] = EDITOR_LINK_STYLE,
  defaults = INLINE_STYLE_DEFAULTS,
) {
  const inheritedLinkColor = toNativeColor(linkStyle?.color)?.toLowerCase();
  const points = new Set([0, content.text.length]);
  for (const { range } of [...content.styles, ...(content.annotations ?? [])]) {
    points.add(range.start);
    points.add(range.end);
  }
  const cuts = Array.from(points).sort((left, right) => left - right);
  return cuts.slice(1).map((end, index): EditorTextRun => {
    const start = cuts[index];
    const inside = ({ range }: { range: EditorTextSelectionRange }) =>
      range.start <= start && end <= range.end;
    const text = content.text.slice(start, end);
    const { style = {} } = content.styles.find(inside) ?? {};
    const linkId = content.annotations?.find(
      annotation => annotation.kind === 'link' && inside(annotation),
    )?.id;
    const tokenId = content.annotations?.find(
      annotation => annotation.kind === 'atomic' && inside(annotation),
    )?.id;
    const identityId = content.annotations?.find(
      annotation => annotation.kind === 'identity' && inside(annotation),
    )?.id;
    const [linkKey, url, explicitLinkColor] = linkId
      ? (JSON.parse(linkId) as LinkIdentity)
      : [];
    const [protectedToken] = tokenId
      ? (JSON.parse(tokenId) as TokenIdentity)
      : [];
    const path = identityId
      ? (JSON.parse(identityId) as InlinePath)
      : undefined;
    const link =
      url !== undefined
        ? {
            ...(linkKey ? contextLinks.get(linkKey) : undefined),
            key: linkKey ?? undefined,
            text,
            url,
          }
        : null;
    const color =
      link &&
      !explicitLinkColor &&
      style.color?.toLowerCase() === inheritedLinkColor
        ? undefined
        : style.color;
    return {
      style: { ...defaults, ...style, color },
      colorExplicit: color !== undefined,
      text,
      link,
      protectedToken,
      inlineContainers: path
        ? path.flatMap(key => {
            const wrapper = contextPaths.get(key);
            return wrapper ? [wrapper] : [];
          })
        : undefined,
    };
  });
}

export function applyInputEdit<
  T extends Pick<EditorInputDocument, 'text' | 'runs'>,
>(
  document: T,
  edit: TextEdit,
  knownRuns: readonly EditorTextRun[],
  linkStyle?: EditorTextElementStyles['a'],
  defaults?: EditorTextStyle,
): T {
  const metadata = getInputMetadata([...document.runs, ...knownRuns]);
  // Inline drawers can change a node's metadata without changing its native
  // text. Use the latest source for every surviving range of that node.
  const sourceRuns = document.runs.map(run => {
    const latestLink = run.link?.key && metadata.contextLinks.get(run.link.key);
    return {
      ...run,
      link:
        latestLink && run.link
          ? { ...run.link, sourceNode: latestLink.sourceNode }
          : run.link,
      inlineContainers: run.inlineContainers?.map(
        wrapper => metadata.contextPaths.get(wrapper.key) ?? wrapper,
      ),
    };
  });
  const { after, before, selected } = splitRunsAroundRange(
    sourceRuns,
    edit.range,
  );
  if (edit.kind === 'style') {
    const patch = Object.fromEntries(
      Object.entries(edit.patch).map(([key, value]) => [
        key,
        value ?? INLINE_STYLE_DEFAULTS[key as keyof EditorTextStyle],
      ]),
    );
    const styledRuns = selected.map(run => ({
      ...run,
      style: { ...run.style, ...patch },
      colorExplicit:
        edit.patch.color === undefined
          ? run.colorExplicit
          : edit.patch.color !== null,
    }));
    return {
      ...document,
      runs: normalizeTextRuns([...before, ...styledRuns, ...after]),
    };
  }
  const inserted = getInsertedRuns(
    edit.inserted,
    metadata,
    linkStyle,
    defaults,
  );
  const runs = normalizeTextRuns([...before, ...inserted, ...after]);
  return { ...document, runs, text: runs.map(run => run.text).join('') };
}

export function toDocumentChange(
  document: Pick<EditorInputDocument, 'text' | 'runs'>,
  selection: EditorTextSelectionRange,
  defaults: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
): InlineTextDocumentChange {
  return {
    selection,
    text: document.text,
    runs: normalizeTextRuns(
      document.runs.map(run => ({
        ...run,
        style: {
          ...run.style,
          align: defaults.align,
          color:
            run.link && !hasLinkColorOverride(run)
              ? undefined
              : (run.style.color ?? defaults.color),
          fontFamily:
            run.style.fontFamily === 'system'
              ? defaults.fontFamily
              : run.style.fontFamily,
          fontSize: run.style.fontSize ?? defaults.fontSize,
          lineHeight: defaults.lineHeight,
          size: defaults.size,
        },
        colorExplicit:
          run.style.color !== undefined &&
          isDefaultTextColor(run.style.color) &&
          (!run.link || run.colorExplicit === true),
      })),
    ),
  };
}
