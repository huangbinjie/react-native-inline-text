/**
 * Regression tests for Web media sizing and wire-format round trips.
 * @author Bin Huang
 * @date 2026-10-08
 */
import { resolveMediaDisplayDimensions } from 'react-native-block-editor/editor/utils/mediaDimensions';

import { buildEditorBodyJson } from '@rte-test/edit/utils/serializer';
import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import { createEditorWidgetRegistry } from "../../../jest/rteRegistry";
import {
  createImageBlock,
  createVideoBlock,
} from "@package-test/components/molecules/editor-widgets/media/mediaBlockFactory";

const baseDimensions = { baseWidth: 800, baseHeight: 600 };

describe('Web media percentage dimensions', () => {
  it('retains a Web video poster after a percentage resize and save', () => {
    const source = {
      type: 'media',
      mediaType: 'VIDEO',
      src: 'https://example.com/video.mp4',
      imageSrc: 'https://example.com/custom-cover.jpg',
      baseWidth: 800,
      baseHeight: 600,
      width: '100%',
      height: '100%',
      version: 2,
    };
    const block = createVideoBlock(source.src, '', {
      ...source,
      sourceNode: source,
    });
    const resized = {
      ...block,
      dirty: true,
      data: {
        ...block.data,
        width: '50%',
        height: '50%',
      },
    };
    const body = buildEditorBodyJson([resized], createEditorWidgetRegistry());
    expect(JSON.parse(body).root.children[0]).toMatchObject({
      width: '50%',
      height: '50%',
      imageSrc: source.imageSrc,
    });
    expect(
      createEditorWidgetRegistry().serializeBodyJsonToHtml(body),
    ).toContain(`poster="${source.imageSrc}"`);
    const replaced = {
      ...resized,
      data: { ...resized.data, url: 'https://example.com/new-video.mp4' },
    };
    expect(
      JSON.parse(buildEditorBodyJson([replaced], createEditorWidgetRegistry()))
        .root.children[0].imageSrc,
    ).not.toBe(source.imageSrc);
  });

  it('scales width and height independently against the container, as Web does', () => {
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '50%', height: '100%' },
        400,
      ),
    ).toEqual({ width: 200, height: 300 });
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '50%', height: '50%' },
        400,
      ),
    ).toEqual({ width: 200, height: 150 });
  });

  it('responds to container changes without minimum sizes stretching small media', () => {
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '50%', height: '50%' },
        100,
      ),
    ).toEqual({ width: 50, height: 37.5 });
  });

  it('respects pixel dimensions and uses natural aspect ratio for auto height', () => {
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '200px', height: '75px' },
        400,
      ),
    ).toEqual({ width: 200, height: 75 });
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '50%', height: 'auto' },
        400,
      ),
    ).toEqual({ width: 200, height: 150 });
  });

  it.each(['IMAGE', 'VIDEO'])(
    'preserves custom Web %s dimensions when saving other content',
    mediaType => {
      const source = {
        type: 'media',
        mediaType,
        src: 'https://example.com/media',
        ...baseDimensions,
        width: '37.5%',
        height: '62.5%',
        version: 2,
      };
      const body = JSON.stringify({
        root: { type: 'root', children: [source] },
      });
      const blocks = createEditorBlocksFromBodyJson(
        body,
        null,
        createEditorWidgetRegistry(),
      );
      const saved = JSON.parse(
        buildEditorBodyJson(blocks, createEditorWidgetRegistry()),
      ).root.children[0];
      expect(saved).toEqual(source);
      expect(resolveMediaDisplayDimensions(saved, 400)).toEqual({
        width: 150,
        height: 187.5,
      });
    },
  );

  it.each(['image', 'video'] as const)(
    'preserves resized %s percentages after save and reload',
    kind => {
      const block =
        kind === 'image'
          ? createImageBlock(
              'https://example.com/media.png',
              '',
              baseDimensions,
            )
          : createVideoBlock(
              'https://example.com/media.mp4',
              '',
              baseDimensions,
            );
      const resized = {
        ...block,
        dirty: true,
        data: {
          ...block.data,
          width: '50%',
          height: '50%',
        },
      };
      const body = buildEditorBodyJson([resized], createEditorWidgetRegistry());
      expect(JSON.parse(body).root.children[0]).toMatchObject({
        width: '50%',
        height: '50%',
        baseWidth: 800,
        baseHeight: 600,
        mediaFit: 'fill',
      });
      const restored = createEditorBlocksFromBodyJson(
        body,
        null,
        createEditorWidgetRegistry(),
      )[0];
      expect(restored.data).toMatchObject({
        width: '50%',
        height: '50%',
        mediaFit: 'fill',
      });
      expect(
        resolveMediaDisplayDimensions(
          restored.data as typeof baseDimensions,
          400,
        ),
      ).toEqual({ width: 200, height: 150 });
      expect(
        createEditorWidgetRegistry().serializeBodyJsonToHtml(body),
      ).toContain('width:50%;');
    },
  );

  it('preserves numeric pixel display dimensions when saving', () => {
    const node = JSON.parse(
      buildEditorBodyJson(
        [
          createImageBlock('https://example.com/media.png', '', {
            ...baseDimensions,
            width: 200,
            height: 75,
          }),
        ],
        createEditorWidgetRegistry(),
      ),
    ).root.children[0];
    expect(node).toMatchObject({ width: '200px', height: '75px' });
  });
});
