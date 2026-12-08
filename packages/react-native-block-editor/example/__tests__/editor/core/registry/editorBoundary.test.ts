/**
 * @author 黄斌杰
 * @date 2026-10-12
 * @description Keep the text core independent from concrete external widgets.
 */
import { existsSync, readFileSync, readdirSync } from 'fs';
import path from 'path';
import { collectFontRequests } from 'react-native-block-editor/editor/core/fonts/collectFontRequests';
import { createDefaultWidgetRegistry } from 'react-native-block-editor/editor/core/registerTextWidgets';
import { createRteWidgetDefinition } from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { buildBodyJsonFromEditorBlocks } from 'react-native-block-editor/editor/serialization/serialize';
import { createRichTextViewRegistry } from 'react-native-block-editor/editor/view/createRichTextViewRegistry';
import { textNodeDefinitions } from 'react-native-block-editor/text';
import ts from 'typescript';

import { buildRichTextNodesFromEditorBlock } from '@rte-test/edit/utils/serializer';
import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import { createEditorWidgetRegistry } from "@test-harness/rteRegistry";

const packageSource = path.join(
  path.dirname(require.resolve('react-native-block-editor/package.json')),
  'src',
);
const packageMolecules = path.join(packageSource, 'components/molecules');
const editorRoot = path.join(packageMolecules, 'editor');
const widgetsRoot = path.join(packageMolecules, 'editor-widgets');

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.tsx?$/.test(file) && !/\.test\./.test(file) ? [file] : [];
  });
}

describe('editor extension boundary', () => {
  it.each(['container', 'leaf', 'empty-leaf'] as const)(
    'uses inline kind as the only admission rule and keeps default node identity (shape: %s)',
    kind => {
      const leaf = kind !== 'container';
      const registry = createEditorWidgetRegistry();
      registry.register(
        createRteWidgetDefinition({
          key: 'custom-inline',
          wireType: 'custom-inline',
          kind: 'inline',
        }),
      );
      const source = {
        type: 'custom-inline',
        future: { keep: true },
        ...(leaf
          ? {
              text: 'Before',
              ...(kind === 'empty-leaf' ? { children: [] } : {}),
            }
          : { children: [{ type: 'extended-text', text: 'Before' }] }),
      };
      const blocks = createEditorBlocksFromBodyJson(
        JSON.stringify({
          root: {
            type: 'root',
            children: [{ type: 'katana-paragraph', children: [source] }],
          },
        }),
        null,
        registry,
      );
      expect(blocks[0].widgetKey).toBe('text');
      const block =
        blocks[0] as import("@package-test/components/molecules/editor-widgets/text/types").EditorTextBlock;
      block.dirty = true;
      block.data.runs = block.data.runs.map(run => ({ ...run, text: 'After' }));
      block.data.text = 'After';
      const saved = JSON.parse(buildBodyJsonFromEditorBlocks(blocks, registry))
        .root.children[0].children[0];
      expect(saved).toMatchObject({
        type: 'custom-inline',
        future: { keep: true },
      });
      if (leaf) {
        expect(saved.text).toBe('After');
        expect(saved.children).toEqual(kind === 'empty-leaf' ? [] : undefined);
      } else expect(saved.children[0].text).toBe('After');
    },
  );
  it.each(['paragraph', 'heading', 'quote', 'list'])(
    'encodes inline data through its registered codec inside %s',
    kind => {
      const registry = createEditorWidgetRegistry();
      registry.register(
        createRteWidgetDefinition({
          key: 'inline-payload',
          wireType: 'inline-payload',
          kind: 'inline',
          decode: node => ({
            sourceNode: node,
            runs: [
              { text: String(node.payload), style: DEFAULT_EDITOR_TEXT_STYLE },
            ],
          }),
          encode: data => ({
            type: 'inline-payload',
            payload: data.runs.map(run => run.text).join(''),
            future: data.sourceNode.future,
          }),
        }),
      );
      const children = [
        { type: 'inline-payload', payload: 'Before', future: 'keep' },
      ];
      const node =
        kind === 'list'
          ? {
              type: 'list',
              listType: 'bullet',
              tag: 'ul',
              children: [{ type: 'extended-listitem', children }],
            }
          : {
              type: kind,
              tag: kind === 'heading' ? 'h2' : undefined,
              children,
            };
      const blocks = createEditorBlocksFromBodyJson(
        JSON.stringify({ root: { type: 'root', children: [node] } }),
        null,
        registry,
      );
      for (const block of blocks as import("@package-test/components/molecules/editor-widgets/text/types").EditorTextBlock[]) {
        block.dirty = true;
        block.data.text = 'After';
        block.data.runs = block.data.runs.map(run => ({
          ...run,
          text: 'After',
        }));
      }
      const saved = buildBodyJsonFromEditorBlocks(blocks, registry);
      expect(saved).toContain('"payload":"After"');
      expect(saved).toContain('"future":"keep"');
      expect(saved).not.toContain('Before');
    },
  );
  it('does not interpret or declare default text-node editing state in core', () => {
    const states = new Set([
      'heading',
      'listType',
      'blockQuote',
      'listLevel',
      'listHost',
    ]);
    const violations: string[] = [];
    for (const file of sourceFiles(editorRoot)) {
      const source = ts.createSourceFile(
        file,
        readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      );
      const visit = (node: ts.Node) => {
        if (
          (ts.isPropertyAccessExpression(node) ||
            ts.isPropertySignature(node)) &&
          node.name &&
          states.has(node.name.getText(source))
        ) {
          violations.push(
            `${path.relative(__dirname, file)}: ${node.name.getText(source)}`,
          );
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(violations).toEqual([]);
  });
  it('has no production import of editor-widgets', () => {
    const root = editorRoot;
    const violations = sourceFiles(root).filter(file => {
      const source = readFileSync(file, 'utf8');
      return /(?:from\s*|import\s*\(|require\s*\()\s*['"][^'"]*editor-widgets/.test(
        source,
      );
    });
    expect(violations).toEqual([]);
  });

  it('keeps the host font catalog, names and loader outside production core', () => {
    const root = editorRoot;
    const violations = sourceFiles(root).filter(file =>
      /['"]@\/(?:constants\/font(?:FamilyNames)?['"]|utils\/font\/)/.test(
        readFileSync(file, 'utf8'),
      ),
    );
    expect(violations.map(file => path.relative(root, file))).toEqual([]);
  });

  it('ships only text widget modules', () => {
    expect(readdirSync(widgetsRoot).sort()).toEqual(['defaultWidgetDefinitions.ts', 'text']);
    expect(existsSync(path.join(widgetsRoot, 'structure'))).toBe(false);
    expect(existsSync(path.join(widgetsRoot, 'media'))).toBe(false);
  });

  it('ships text commands and leaves toolbar and drawer UI to the host', () => {
    const retiredModule = /^(?:components\/molecules\/(?:app-drawer|dropdown-menu|form)\/|.*\/(?:EditorTextToolbar|EditorTypographyDrawer|TextEditingControls|EditorColorDrawer|EditorLinkDrawer|EditorInsertBlockDrawer|ColorPickerDrawer)\.tsx$)/;
    const shippedHostModules = sourceFiles(packageSource)
      .map(file => path.relative(packageSource, file))
      .filter(file => retiredModule.test(file));
    expect(shippedHostModules).toEqual([]);
    const text = textNodeDefinitions.find(definition => definition.key === 'text');
    expect(text?.textBlocks).toHaveProperty('Commands');
    expect(text?.textBlocks).not.toHaveProperty('Controls');
    expect(text?.textBlocks).not.toHaveProperty('LinkDrawer');
  });

  it('keeps Post navigation outside the default link and text modules', () => {
    const widgets = widgetsRoot;
    const violations = ['text']
      .flatMap(directory => sourceFiles(path.join(widgets, directory)))
      .flatMap(file =>
        ts
          .preProcessFile(readFileSync(file, 'utf8'), true)
          .importedFiles.map(reference => reference.fileName)
          .filter(name => /(?:^|\/)(post-rte|cta|postFormTarget)\b/.test(name))
          .map(name => `${path.relative(widgets, file)}: ${name}`),
      );
    expect(violations).toEqual([]);
  });

  it('does not pull host business modules into the default widget dependency graph', () => {
    const src = packageSource;
    const knownFiles = new Set(sourceFiles(src));
    const entry = path.join(widgetsRoot, 'defaultWidgetDefinitions.ts');
    const queue = new Map([[entry, [path.relative(src, entry)]]]);
    const violations: string[] = [];
    for (const [file, chain] of queue) {
      const { importedFiles } = ts.preProcessFile(
        readFileSync(file, 'utf8'),
        true,
      );
      for (const { fileName: name } of importedFiles) {
        const target = name.startsWith('@/')
          ? path.resolve(src, name.slice(2))
          : name.startsWith('.')
            ? path.resolve(path.dirname(file), name)
            : undefined;
        if (!target) continue;
        const relative = path.relative(src, target);
        if (
          name.startsWith('@/') ||
          relative.startsWith(`..${path.sep}`) ||
          /^(?:components\/molecules\/(?:post-rte|editor-widgets\/(?:cta|event|promotion|structure\/(?:product[^/]*|share-and-earn)))(?:\/|$)|hooks\/posts\/|(?:services\/(?:app-terminal|mediaUpload)|themes\/post|constants\/media|utils\/(?:image\/cloudinary|random))(?:\/|$))/.test(
            relative,
          )
        ) {
          violations.push([...chain, relative].join(' -> '));
          continue;
        }
        const resolved = [
          target,
          ...['.ts', '.tsx', '/index.ts', '/index.tsx'].map(
            suffix => target + suffix,
          ),
        ].find(candidate => knownFiles.has(candidate));
        if (resolved && !queue.has(resolved))
          queue.set(resolved, [...chain, relative]);
      }
    }
    expect(violations).toEqual([]);
  });

  it('can load the editor font modules without resolving host source files', () => {
    const root = editorRoot;
    const knownFiles = new Set(sourceFiles(packageSource));
    const files = new Set([
      ...sourceFiles(path.join(root, 'core/fonts')),
      path.join(root, 'utils/fontFamily.ts'),
    ]);
    const violations: string[] = [];
    for (const file of files) {
      const source = ts.createSourceFile(
        file,
        readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
      );
      for (const statement of source.statements) {
        if (
          !ts.isImportDeclaration(statement) ||
          statement.importClause?.isTypeOnly
        )
          continue;
        if (!ts.isStringLiteral(statement.moduleSpecifier)) continue;
        const name = statement.moduleSpecifier.text;
        if (!name.startsWith('.') && !name.startsWith('@/')) continue;
        const base = path.resolve(path.dirname(file), name);
        const resolved = ['.ts', '.tsx', '/index.ts', '/index.tsx']
          .map(ext => base + ext)
          .find(candidate => knownFiles.has(candidate));
        if (resolved) files.add(resolved);
        else violations.push(`${path.relative(root, file)}: ${name}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps default wire aliases outside production core code', () => {
    const wireTypes = new Set([
      'katana-paragraph',
      'extended-heading',
      'katana-heading',
      'extended-listitem',
      'extended-quote',
      'autolink',
      'bookmark',
      'bookmark-indicator',
      'layout-container',
      'layout-item',
      'collapsible-container',
      'katana-table',
      'media-image',
      'media-video',
      'tabs-container',
      'linebreak',
    ]);
    const violations: string[] = [];
    for (const file of sourceFiles(editorRoot)) {
      const source = ts.createSourceFile(
        file,
        readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      );
      const visit = (node: ts.Node) => {
        if (ts.isStringLiteralLike(node) && wireTypes.has(node.text))
          violations.push(`${path.relative(__dirname, file)}: ${node.text}`);
        if (
          ts.isBinaryExpression(node) &&
          ts.isPropertyAccessExpression(node.left) &&
          ['type', 'widgetKey'].includes(node.left.name.text) &&
          ts.isStringLiteralLike(node.right) &&
          [
            'paragraph',
            'heading',
            'list',
            'listitem',
            'quote',
            'link',
            'image',
            'video',
            'media',
            'embed',
            'table',
          ].includes(node.right.text)
        ) {
          violations.push(
            `${path.relative(__dirname, file)}: node type comparison ${node.right.text}`,
          );
        }
        if (
          ts.isPropertyAssignment(node) &&
          ['type', 'widgetKey'].includes(node.name.getText(source)) &&
          ts.isStringLiteralLike(node.initializer) &&
          [
            'paragraph',
            'heading',
            'list',
            'listitem',
            'quote',
            'link',
            'image',
            'video',
            'media',
            'embed',
            'table',
          ].includes(node.initializer.text)
        ) {
          violations.push(
            `${path.relative(__dirname, file)}: node type construction ${node.initializer.text}`,
          );
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(violations).toEqual([]);
  });

  it('collects font attributes without interpreting node names', () => {
    expect(
      collectFontRequests(
        [{ type: 'custom-title', style: 'font-weight: 700' }],
        'Inter',
      ),
    ).toContainEqual({ family: 'Inter', weight: 700, italic: false });
    expect(collectFontRequests([{ type: 'heading' }], 'Inter')).toContainEqual({
      family: 'Inter',
      weight: 400,
      italic: false,
    });
  });

  it('keeps visible node rules outside the core registry', () => {
    const core = createRichTextViewRegistry();
    expect(core.getByKey('text')).toBeUndefined();
    expect(
      createEditorBlocksFromBodyJson(undefined, undefined, core)[0]?.widgetKey,
    ).toBe('text');
    for (const type of [
      'paragraph',
      'katana-paragraph',
      'heading',
      'quote',
      'list',
      'text',
      'link',
      'media',
      'horizontalrule',
      'layout-container',
      'collapsible-container',
      'katana-table',
      'event-info-banner',
    ]) {
      expect(core.getViewByWireType(type, { type })).toBeUndefined();
    }
    const application = createEditorWidgetRegistry();
    for (const type of [
      'paragraph',
      'katana-paragraph',
      'heading',
      'quote',
      'list',
      'text',
      'link',
    ]) {
      expect(
        application.getViewByWireType(type, {
          type,
        }),
      ).toBeDefined();
    }
    expect(application.getViewByWireType('event-info-banner', { type: 'event-info-banner' })).toBeUndefined();
    // Composition must not mutate a caller's core-only registry.
    createEditorWidgetRegistry(core);
    expect(
      core.getViewByWireType('horizontalrule', { type: 'horizontalrule' }),
    ).toBeUndefined();
  });

  it('composes the public core factory with external text rules without mutating its source', () => {
    const core = createDefaultWidgetRegistry();
    const registry = createEditorWidgetRegistry(core);
    const source = JSON.stringify({
      root: {
        type: 'root',
        children: [
          {
            type: 'katana-paragraph',
            children: [{ type: 'extended-text', text: 'Text' }],
          },
        ],
      },
    });
    const blocks = createEditorBlocksFromBodyJson(source, null, registry);
    expect(registry.getByKey('text')?.textBlocks).toBeDefined();
    expect(core.getByKey('text')).toBeUndefined();
    expect(blocks[0].widgetKey).toBe('text');
    expect(
      JSON.parse(buildBodyJsonFromEditorBlocks(blocks, registry)).root
        .children[0].children[0].text,
    ).toBe('Text');
  });

  it('keeps a caller HTML renderer instead of replacing it with the App default', () => {
    const core = createRichTextViewRegistry();
    const imageRenderer = () => null;
    core.registerHtmlRenderers({ img: imageRenderer });
    expect(createEditorWidgetRegistry(core).getHtmlRenderers().img).toBe(
      imageRenderer,
    );
  });

  it('preserves HTML adapters when cloning a caller registry', () => {
    const application = createEditorWidgetRegistry();
    application.registerHtmlRenderers({ 'fixture-widget': () => null });
    expect(application.getHtmlRenderers()['fixture-widget']).toBeDefined();
    expect(application.clone().getHtmlRenderers()['fixture-widget']).toBe(
      application.getHtmlRenderers()['fixture-widget'],
    );
  });
});

it('requires a definition to encode an external block', () => {
  const block = { id: 'fixture', widgetKey: 'fixture', data: { payload: 'hello' } };
  expect(() => buildRichTextNodesFromEditorBlock(block)).toThrow(
    'Widget must be registered before encoding',
  );
  const registry = createEditorWidgetRegistry();
  registry.register(createRteWidgetDefinition({
    key: 'fixture', wireType: 'fixture-node', kind: 'block',
    component: () => null,
    encode: (data: { payload: string }) => ({ type: 'fixture-node', payload: data.payload }),
  }));
  expect(buildRichTextNodesFromEditorBlock(block, registry)[0]).toMatchObject({
    type: 'fixture-node', payload: 'hello',
  });
});
