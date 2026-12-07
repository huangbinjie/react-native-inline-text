/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Anchor scrolling uses the current document and survives target replacement.
 */
import {
  type AnchorMeasure,
  RteAnchors,
} from '@rte-test/core/runtime/RteAnchors';

const measured = (y: number): AnchorMeasure => ({
  measureInWindow: callback => callback(0, y, 100, 20),
});

it('scrolls to the registered target using the current scroll offset', async () => {
  const scrollTo = jest.fn();
  const anchors = new RteAnchors(() => ({
    node: { ...measured(100), scrollTo },
    offset: 50,
  }));
  const unregister = anchors.register(
    ['bookmark-id', 'bookmark-hash'],
    measured(300),
  );
  expect(await anchors.scrollToAnchor('bookmark-hash')).toBe(true);
  expect(scrollTo).toHaveBeenCalledWith({ y: 250, animated: true });
  unregister();
  expect(await anchors.scrollToAnchor('bookmark-id')).toBe(false);
});

it('keeps a replacement anchor when the old input unmounts and isolates documents', async () => {
  const scrollTo = jest.fn();
  const scroll = () => ({ node: { ...measured(100), scrollTo }, offset: 0 });
  const anchors = new RteAnchors(scroll);
  const oldCleanup = anchors.register(['same-id'], measured(200));
  anchors.register(['same-id'], measured(400));
  oldCleanup();
  expect(await anchors.scrollToAnchor('same-id')).toBe(true);
  expect(scrollTo).toHaveBeenCalledWith({ y: 300, animated: true });
  expect(await new RteAnchors(scroll).scrollToAnchor('same-id')).toBe(false);
});

it('reveals retained content before measuring its current anchor', async () => {
  const scrollTo = jest.fn();
  const anchors = new RteAnchors(() => ({
    node: { ...measured(100), scrollTo },
    offset: 0,
  }));
  const hidden = { measureInWindow: jest.fn() };
  const reveal = jest.fn(async () => {
    anchors.register(['hidden'], measured(400));
  });
  anchors.register(['hidden'], hidden, reveal);

  expect(await anchors.scrollToAnchor('hidden')).toBe(true);
  expect(reveal).toHaveBeenCalledTimes(1);
  expect(hidden.measureInWindow).not.toHaveBeenCalled();
  expect(scrollTo).toHaveBeenCalledWith({ y: 300, animated: true });
});
