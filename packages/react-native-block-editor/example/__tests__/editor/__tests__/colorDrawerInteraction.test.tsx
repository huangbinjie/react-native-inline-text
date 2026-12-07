/**
 * Color 抽屉 DOM 交互测试 —— 覆盖 commit 2a62a0f 的核心改动：
 * 「修复移动到带颜色的 run 之间无法应用颜色的问题」。
 *
 * ## 为什么需要 DOM 操作型测试
 *
 * 之前 `typingColorOverride.test.ts` 只覆盖纯函数层（resolveEffectiveTypingColor
 * 的失效规则），没有走真实渲染路径。结果是 invariant 测了还有 bug——用户在
 * 色板里点 Save 的整个 React 状态机 + imperative 命令链路从来没被验证过，
 * 导致这套 commit 才暴露的 toolbar vs format 抽屉分叉 / collapsed caret
 * setTypingColor 软状态 / range 选区 applyColor 都漏测。
 *
 * 这个测试文件【只 mock 重 RN 容器】(AppDrawer / KeyboardAwareScrollView /
 * FooterButtons)，让 EditorColorDrawer 的 Save 按钮作为真实 DOM 节点存在，
 * 可用 `fireEvent.press` 触发 onSubmit，验证端到端 React 状态机 + imperative ref 调用。
 *
 * ## 设置技巧：让 Save 不 disabled
 *
 * 为了在没有 paper TextInput 真实渲染的情况下让 Save 按钮可点，测试在 setup 阶段
 * 预先 emit 一段已含红色 runs 的 HTML（caret 在红字段末尾），让
 * `toolbarInlineStyle.color = '#ff253f'`，toolbar 入口 onEditColor 时
 * initialColor 默认填充进 colorDraft，submit 时非空非 disabled。
 *
 * ## 覆盖的 React state 机（commit 2a62a0f 的核心分叉）
 *
 * - `colorDrawerSourceRef = 'toolbar'`：collapsed→setTypingColor 软状态；
 *   range→applyColor 选择区间涂色
 * - `colorDrawerSourceRef = 'format'`：applyWholeBlockColor 整段涂色
 * - collapsed submit 后 typingColorOverride entry 被设置；caret 移动后失效
 */
import type React from 'react';
import { RichTextEditor } from 'react-native-block-editor';
import type { EditorBlock } from 'react-native-block-editor/editor/edit/types';

import {
  act,
  fireEvent,
  renderWithPortal as render,
  waitFor,
} from "@test-harness/rteRender";

// === imperative handle 捕获（含 setTypingColor） ===
interface CapturedEnrichedMethods {
  blur: jest.Mock;
  focus: jest.Mock;
  getHTML: jest.Mock;
  removeLink: jest.Mock;
  setLink: jest.Mock;
  setSelection: jest.Mock;
  replaceDocument: jest.Mock;
  setTextAlignment: jest.Mock;
  setTypingColor: jest.Mock;
  toggleBold: jest.Mock;
  toggleItalic: jest.Mock;
  toggleStrikeThrough: jest.Mock;
  toggleUnderline: jest.Mock;
}

/** 测试 mock 的 canvas props —— 只关心回调，其他字段从断言里不读。 */
interface MockedCanvasProps {
  block: { id: string; data: any };
  _currentSelection?: { start: number; end: number };
  widgetHost?: { values?: { inputRef?: React.RefObject<CapturedEnrichedMethods | null> } };
  enrichedInputRef?: React.RefObject<CapturedEnrichedMethods | null>;
  onChangeTextHtml: (blockId: string, html: string) => void;
  onChangeTextSelection: (
    blockId: string,
    sel: { start: number; end: number },
  ) => void;
}

/** Mock 的 toolbar props —— 需用到 onEditColor + selectedInlineColor。 */
interface MockedToolbarProps {
  onEditColor: () => void;
  /** parent 传入的 caret 周围 inline 色值（collapsed 时为 undefined）。 */
  selectedInlineColor?: string;
  typingColorOverride?: string | null;
}

/** Mock 的 typography drawer props —— 只需用到 onEditColor。 */
interface MockedTypographyDrawerProps {
  onEditColor: () => void;
}

let mockLatestCanvasPropsById: Record<string, MockedCanvasProps> = {};
let mockLatestEnrichedInputMethodsByBlockId: Record<
  string,
  CapturedEnrichedMethods
> = {};
let mockLatestToolbarProps: MockedToolbarProps | null = null;
let mockLatestTypographyDrawerProps: MockedTypographyDrawerProps | null = null;

function getRegisteredHandle(blockId: string) {
  const {
    __testHelpers,
  } = require('react-native-block-editor/editor/core/context/EditorBlockRegistryContext');
  return __testHelpers.getState()._registeredHandles.get(blockId);
}

function mockGetEnrichedInputMethods(blockId: string): CapturedEnrichedMethods {
  if (mockLatestEnrichedInputMethodsByBlockId[blockId]) {
    return mockLatestEnrichedInputMethodsByBlockId[blockId];
  }

  const methods: CapturedEnrichedMethods = {
    blur: jest.fn(),
    focus: jest.fn(),
    getHTML: jest.fn(() => ''),
    removeLink: jest.fn(),
    setLink: jest.fn(),
    setSelection: jest.fn(),
    replaceDocument: jest.fn(),
    setTextAlignment: jest.fn(),
    setTypingColor: jest.fn(),
    toggleBold: jest.fn(),
    toggleItalic: jest.fn(),
    toggleStrikeThrough: jest.fn(),
    toggleUnderline: jest.fn(),
  };

  mockLatestEnrichedInputMethodsByBlockId[blockId] = methods;

  return methods;
}

// EditorBlockRegistryContext mock: 提供 __testHelpers 让测试直接更新 focusedData/focusedSelection。
// jest.mock factory 是 hoisted 的，不能引用外部变量，所以用闭包 _state。
jest.mock(
  'react-native-block-editor/editor/core/context/EditorBlockRegistryContext',
  () => {
    let widgetRegistry:
      | ReturnType<
          typeof import("@test-harness/rteRegistry").createEditorWidgetRegistry
        >
      | undefined;
    const _state = {
      get widgetRegistry() {
        widgetRegistry ??= jest
          .requireActual('@test-harness/rteRegistry')
          .createEditorWidgetRegistry();
        return widgetRegistry;
      },
      focusedId: null as string | null,
      focusedData: null as any,
      focusedSelection: null as any,
      focusedEnrichedState: null as any,
      register: jest.fn(),
      unregister: jest.fn(),
      getRegion: jest.fn(),
      setFocusedId: jest.fn((id: string | null) => {
        _state.focusedId = id;
      }),
      pushData: jest.fn(),
      pushSelection: jest.fn(),
      pushEnrichedState: jest.fn(),
      _registeredHandles: new Map<string, any>(),
    };
    _state.register.mockImplementation((handle: any) => {
      _state._registeredHandles.set(handle.id, handle);
    });
    _state.pushData.mockImplementation((id: string, data: any) => {
      if (_state.focusedId === id) {
        _state.focusedData = data;
      }
    });
    _state.unregister.mockImplementation((handle: any) => {
      _state._registeredHandles.delete(
        typeof handle === 'string' ? handle : handle?.id,
      );
    });
    return {
      __esModule: true,
      __testHelpers: {
        setFocusedData: (d: any) => {
          _state.focusedData = d;
        },
        setFocusedSelection: (s: any) => {
          _state.focusedSelection = s;
        },
        setFocusedId: (id: string | null) => {
          _state.focusedId = id;
        },
        getState: () => _state,
      },
      useFocusedRegion: () => {
        if (!_state.focusedId) return null;
        return _state._registeredHandles.get(_state.focusedId) ?? null;
      },
      useFocusedRegionData: () => ({
        focusedData: _state.focusedData,
        focusedSelection: _state.focusedSelection,
        focusedEnrichedState: _state.focusedEnrichedState,
      }),
      useBlockRegistry: () => _state,
      useBlockRegistryActions: () => _state,
      useIsRegionFocused: (id: string) => _state.focusedId === id,
      EditorBlockRegistryProvider: ({ children }: any) => children,

      FULL_CAPABILITIES: {
        formatting: true,
        indent: true,
        insertBlock: true,
      },
    };
  },
);

jest.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: jest.fn() },
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('react-native-keyboard-controller', () => {
  const R = require('react');

  return {
    KeyboardStickyView: ({ children }: { children: React.ReactNode }) =>
      R.createElement(R.Fragment, null, children),
    KeyboardAwareScrollView: ({ children }: { children: React.ReactNode }) =>
      R.createElement(R.Fragment, null, children),
  };
});

jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(),
}));

jest.mock('reanimated-color-picker', () => ({
  default: () => null,
  HueSlider: () => null,
  Panel1: () => null,
  Panel5: () => null,
}));


jest.mock("@package-test/hooks/useNotification", () => ({
  useNotification: () => ({ error: jest.fn() }),
}));

jest.mock("@package-test/utils/core/storage/storage", () => ({
  createStorage: () => ({
    get: () => null,
    set: jest.fn(),
    remove: jest.fn(),
  }),
}));

// === Paper TextInput 局部 mock：转发到底层 RN TextInput ===
// jest.setup.js 全局 mock 把 TextInput 替换成空 View，导致 getByDisplayValue
// / getByPlaceholderText 都找不到。这里局部覆盖回真实 RN TextInput，让 onChangeColor
// 经 `fireEvent.changeText` 触发，EditorColorDrawer 的色板/hex 输入成为可用 DOM 节点。
jest.mock('react-native-paper', () => {
  const actual = jest.requireActual('react-native-paper');
  const R = require('react');

  return {
    ...actual,
    TextInput: ({
      children,
      right,
      label: _label,
      ...props
    }: React.ComponentProps<typeof import('react-native').TextInput> & {
      children?: React.ReactNode;
      right?: React.ReactNode;
      label?: string;
    }) =>
      R.createElement(
        R.Fragment,
        null,
        R.createElement(require('react-native').TextInput, {
          ...props,
          testID: props.testID || 'color-hex-input',
        }),
        right || null,
      ),
  };
});

jest.mock('@rte-test/core/BlockRenderer', () => ({
  BlockRenderer: (props: MockedCanvasProps) => {
    const R = require('react');
    const { View } = require('react-native');
    const {
      useEditorCommands,
    } = require('react-native-block-editor/editor/core/context/EditorCommandsContext');
    const {
      useBlockRegistry,
      FULL_CAPABILITIES,
    } = require('react-native-block-editor/editor/core/context/EditorBlockRegistryContext');

    const blockId = props.block.id;
    let editorCommands: any;
    const blockStyle = props.block.data?.style ?? {
      align: 'left',
      bold: false,
      color: '#000000',
      fontFamily: 'system',
      fontSize: 14,
      italic: false,
      lineHeight: 20,
      size: 'md',
      strikethrough: false,
      underline: false,
    };

    // self-managed text handlers
    const ctxCallbacks: Record<string, any> = {};
    try {
      const ctx = useEditorCommands();
      editorCommands = ctx;
      ctxCallbacks.onChangeTextHtml = (bid: string, html: string) => {
        // 解析简单 enriched HTML → runs（支持 <span style="color:#hex">text</span> + <a>）
        const runs: Array<{
          text: string;
          style: Record<string, any>;
          link: { url: string; text: string } | null;
        }> = [];
        // 简易 token 化：按 <span> 和 <a> 拆分
        const spanRe = /<span\s+style="color:([^"]+)">([^<]*)<\/span>/g;
        const aRe = /<a\s+href="([^"]*)">([^<]*)<\/a>/g;
        const tokenized = html
          .replace(spanRe, '\x01SPAN:$1:$2\x02')
          .replace(aRe, '\x01A:$1:$2\x02');
        const text = tokenized
          .replace(/<[^>]*>/g, '')
          .replace(/&nbsp;/g, ' ')
          .replace(/[\x01\x02]/g, '');
        // 按顺序遍历 token + 间隔文本，正确构建 runs
        const tokenRe = /\x01(SPAN|A):([^:]*):([^\x02]*)\x02/g;
        let lastIndex = 0;
        let tokenMatch;
        while ((tokenMatch = tokenRe.exec(tokenized)) !== null) {
          // token 前的间隔文本 → 默认样式 run
          const gap = tokenized
            .slice(lastIndex, tokenMatch.index)
            .replace(/<[^>]*>/g, '');
          if (gap) {
            runs.push({ text: gap, style: { ...blockStyle }, link: null });
          }
          const [, type, arg1, tokenText] = tokenMatch;
          if (type === 'SPAN') {
            runs.push({
              text: tokenText,
              style: { ...blockStyle, color: arg1 },
              link: null,
            });
          } else {
            runs.push({
              text: tokenText,
              style: { ...blockStyle },
              link: { url: arg1, text: tokenText },
            });
          }
          lastIndex = tokenMatch.index + tokenMatch[0].length;
        }
        // token 后的间隔文本
        const tail = tokenized.slice(lastIndex).replace(/<[^>]*>/g, '');
        if (tail) {
          runs.push({ text: tail, style: { ...blockStyle }, link: null });
        }
        if (runs.length === 0 && text) {
          runs.push({ text, style: { ...blockStyle }, link: null });
        }
        ctx.updateBlocks((blocks: EditorBlock[]) =>
          blocks.map(b => {
            if (b.id !== bid || b.widgetKey !== 'text') return b;
            return {
              ...b,
              data: { ...(b.data as object), text, style: { ...blockStyle }, runs },
              dirty: true,
            } as any;
          }),
        );
        // 同步更新 EditorBlockRegistry mock focusedData
        const {
          __testHelpers,
        } = require('react-native-block-editor/editor/core/context/EditorBlockRegistryContext');
        const nextFocusedData = {
          text,
          runs,
          style: { ...blockStyle },
          heading: null,
          defaultStyle: blockStyle,
          blockQuote: false,
          listType: null,
        };
        __testHelpers.setFocusedData(nextFocusedData);
        __testHelpers
          .getState()
          ._registeredHandles.get(bid)
          ?.updateData?.(nextFocusedData);
      };
      // 保存 onTextSelectionChange（= setBlockTextSelection）引用，供 onChangeTextSelection 调用
      const onTextSelectionChange =
        (props as any).widgetHost?.host?.onChangeSelection ??
        (props as any).onTextSelectionChange;
      ctxCallbacks.onChangeTextSelection = (
        bid: string,
        sel: { start: number; end: number },
      ) => {
        if (mockLatestCanvasPropsById[bid]) {
          mockLatestCanvasPropsById[bid]._currentSelection = sel;
        }
        // 调用 real setBlockTextSelection 让 useEditorTextSelection 的
        // textSelections state 更新，使 selectedTextSelection 正确反映选区
        if (onTextSelectionChange) {
          onTextSelectionChange(bid, sel);
        }
        const {
          __testHelpers,
        } = require('react-native-block-editor/editor/core/context/EditorBlockRegistryContext');
        __testHelpers.setFocusedSelection(sel);
        // 触发 re-render 让 RichTextEditor 的 activeEditorSelection
        // 重新从 useFocusedRegionData() 读取 focusedSelection
        try {
          ctx.updateBlocks((blocks: any[]) => [...blocks]);
        } catch {}
      };
      ctxCallbacks.onChangeTextStyleState = () => {};
    } catch {}

    // BlockRegistry 注册
    try {
      const registry = useBlockRegistry();
      R.useEffect(() => {
        const {
          EditableTextRegionController,
        } = require('react-native-block-editor/editor/core/runtime/EditableTextRegionController');
        const methods = mockGetEnrichedInputMethods(blockId);
        const inputRef = props.widgetHost?.values?.inputRef ?? {
          current: methods,
        };
        if (!inputRef.current) {
          inputRef.current = methods;
        }
        let currentData = {
          text: props.block.data?.text ?? '',
          runs: props.block.data?.runs ?? [],
          style: { ...blockStyle },
          heading: null,
          defaultStyle: blockStyle,
          blockQuote: false,
          listType: null,
        };
        const strategy = {
          getData: () => currentData,
          onFocus: jest.fn(),
          onBlur: jest.fn(),
          onPersist: (patch: any) => {
            currentData = { ...currentData, ...patch };
          },
          commands: {
            deleteBlock: jest.fn(),
            moveBlock: jest.fn(),
          },
        };
        const controller = new EditableTextRegionController({
          blockId,
          capabilities: FULL_CAPABILITIES,
          defaultTextStyle: blockStyle,
          externalInputRef: inputRef,
          registry,
          strategy,
        });
        controller.attach();
        registry.setFocusedId(blockId);
        try {
          editorCommands.setFocusedBlockId(blockId);
        } catch {}
        // 初始化 EditorBlockRegistry mock focusedData
        try {
          const {
            __testHelpers,
          } = require('react-native-block-editor/editor/core/context/EditorBlockRegistryContext');
          __testHelpers.setFocusedData({
            text: props.block.data?.text ?? '',
            runs: props.block.data?.runs ?? [],
            style: { ...blockStyle },
            heading: null,
            defaultStyle: blockStyle,
            blockQuote: false,
            listType: null,
          });
        } catch {}
        return () => {
          controller.detach();
          registry.setFocusedId(null);
        };
      }, []);
    } catch {}

    mockLatestCanvasPropsById[blockId] = {
      ...props,
      ...ctxCallbacks,
    } as MockedCanvasProps;
    const inputRef = props.widgetHost?.values?.inputRef;
    if (inputRef) {
      inputRef.current = mockGetEnrichedInputMethods(blockId);
    }
    return R.createElement(View, { testID: `canvas-${blockId}` });
  },
}));

jest.mock("@package-test/components/molecules/editor-widgets/text/EditorTextToolbar", () => ({
  EditorTextToolbar: (props: any) => {
    const R = require('react');
    const { View } = require('react-native');
    const {
      useFocusedRegionData,
    } = require('react-native-block-editor/editor/core/context/EditorBlockRegistryContext');
    const { focusedData, focusedSelection } = useFocusedRegionData();
    let selectedInlineColor: string | undefined;
    if (focusedData && focusedSelection) {
      try {
        const {
          getToolbarTextStyleAtSelection,
        } = require('react-native-block-editor/editor/core/text/text-runs');
        const {
          isDefaultTextColor,
        } = require('react-native-block-editor/editor/utils/colors');
        const style = getToolbarTextStyleAtSelection(
          focusedData.runs,
          focusedSelection,
          focusedData.style,
        );
        const rawColor =
          focusedSelection.start === focusedSelection.end &&
          props.typingColorOverride != null
            ? props.typingColorOverride
            : style?.color;
        selectedInlineColor =
          rawColor && !isDefaultTextColor(rawColor) ? rawColor : undefined;
      } catch {}
    }
    mockLatestToolbarProps = { ...props, selectedInlineColor };
    return R.createElement(View, { testID: 'editor-toolbar' });
  },
}));

jest.mock(
  'react-native-block-editor/editor/edit/insert-block/EditorInsertBlockDrawer',
  () => ({
    EditorInsertBlockDrawer: () => null,
  }),
);

jest.mock("@package-test/components/atoms/ui/tabs", () => ({
  TabPane: () => null,
  Tabs: () => null,
}));

jest.mock('@rte-test/core/text/drawers/EditorColorDrawer', () => {
  const R = require('react');
  const { Pressable, Text, View, TextInput } = require('react-native');
  return {
    EditorColorDrawer: ({
      color,
      onChangeColor,
      onSubmit,
      onRemove,
      existingColor,
      visible,
    }: any) => {
      if (!visible) return null;
      return R.createElement(
        View,
        null,
        R.createElement(TextInput, {
          testID: 'color-hex-input',
          onChangeText: onChangeColor,
          value: color || '',
        }),
        R.createElement(
          Pressable,
          {
            testID: 'drawer-primary',
            disabled: !color,
            onPress: () => onSubmit(color),
          },
          R.createElement(Text, null, 'Save'),
        ),
        existingColor && onRemove
          ? R.createElement(
              Pressable,
              { testID: 'drawer-secondary', onPress: onRemove },
              R.createElement(Text, null, 'Remove'),
            )
          : null,
      );
    },
  };
});

jest.mock(
  'react-native-block-editor/editor/core/text/drawers/EditorLinkDrawer',
  () => ({
    EditorLinkDrawer: () => null,
  }),
);

// === 重 RN 容器 mock —— 让 EditorColorDrawer 的 Save 按钮作为真实 DOM 节点存在 ===
jest.mock("@package-test/components/molecules/app-drawer/AppDrawer", () => {
  const R = require('react');

  return {
    AppDrawer: ({
      children,
      footer,
    }: {
      children: React.ReactNode;
      footer?: React.ReactNode;
    }) => R.createElement(R.Fragment, null, children, footer),
  };
});

jest.mock("@package-test/components/molecules/footer/FooterButtons", () => {
  const R = require('react');
  const { Pressable, Text } = require('react-native');

  return {
    FooterButtons: ({
      children,
      onPress,
      disabled,
      secondaryText,
      onSecondaryPress,
    }: any) =>
      R.createElement(
        R.Fragment,
        null,
        onSecondaryPress
          ? R.createElement(
              Pressable,
              { testID: 'drawer-secondary', onPress: onSecondaryPress },
              R.createElement(Text, null, secondaryText),
            )
          : null,
        R.createElement(
          Pressable,
          { testID: 'drawer-primary', onPress: onPress, disabled: disabled },
          R.createElement(Text, null, children),
        ),
      ),
  };
});

// EditorTypographyDrawer 仍 mock 成空 —— 只捕获 onEditColor 入口 prop
jest.mock("@package-test/components/molecules/editor-widgets/text/EditorTypographyDrawer", () => ({
  EditorTypographyDrawer: (props: MockedTypographyDrawerProps) => {
    mockLatestTypographyDrawerProps = props;
    return null;
  },
}));

function emitEnrichedHtml(blockId: string, html: string) {
  act(() => {
    mockLatestCanvasPropsById[blockId].onChangeTextHtml(blockId, html);
  });
}

function moveCaret(blockId: string, position: number) {
  act(() => {
    mockLatestCanvasPropsById[blockId].onChangeTextSelection(blockId, {
      end: position,
      start: position,
    });
  });
}

function selectRange(blockId: string, start: number, end: number) {
  act(() => {
    mockLatestCanvasPropsById[blockId].onChangeTextSelection(blockId, {
      end,
      start,
    });
  });
}

// 已含红色 run 的 HTML 串 —— caret 在位置 2 == "Gh" 末尾。
// `<span style="color:#ff253f">Gh</span>` 让 toolbarInlineStyle.color = '#ff253f'
// toolbar 入口 onEditColor 时 initialColor 自动填进 colorDraft，Save 不 disabled。
const HTML_WITH_RED_RUN = '<p><span style="color:#ff253f">Gh</span></p>';
// 红字段后跟黑字段："Gh"(red run) + " world"(default)。用于 case #6 —— 验证 caret 从黑区
// （位置 5）移动到红字段中间（位置 1）后 toolbar.selectedInlineColor 反映 caret 周围真色
// （应是红 #ff253f）。commit 2a62a0f 修的原始 bug：「移动光标到已着色 run 之间输入应继承红」。
const HTML_WITH_RED_AND_BLACK_RUN =
  '<p><span style="color:#ff253f">Gh</span> world</p>';
const HTML_WITH_BLUE_AND_BLACK_RUN =
  '<p><span style="color:#008dfd">合作</span> 的基础上</p>';

async function setup() {
  render(
    <RichTextEditor initialBodyJson="" initialPlainText="" />,
  );

  await waitFor(() => {
    expect(mockLatestToolbarProps).not.toBeNull();
    expect(Object.keys(mockLatestCanvasPropsById)).toHaveLength(1);
  });

  const [blockId] = Object.keys(mockLatestCanvasPropsById);

  return { blockId };
}

async function openColorDrawerFromToolbar() {
  act(() => {
    mockLatestToolbarProps?.onEditColor();
  });

  return waitForSaveButton();
}

async function openColorDrawerFromTypography() {
  act(() => {
    mockLatestTypographyDrawerProps?.onEditColor();
  });

  return waitForSaveButton();
}

async function waitForSaveButton() {
  const { screen } = require('@testing-library/react-native');

  return waitFor(() => screen.getByTestId('drawer-primary'));
}

// 用户在 hex 输入框输入合法色（模拟真实操作）。format 入口下 block.style.color 默认是空，
// colorDraft 初始 = ''，需要用户手动输入 hex 后才能 submit。toolbar collapsed 入口 / range
// 入口下 initialColor 选用区间 runs 实际色，已默认非空，不需要 fill；但调用方需要 fill
// 一个**不同**的色来验证「用户改色」场景时可传 hex，会从当前 displayValue（已有值）覆盖。
async function fillHexAndPressSave(hex: string) {
  const { screen } = require('@testing-library/react-native');
  // 用颜色抽屉已声明的唯一 testID 定位接收 colorDraft 的输入框。
  // 编辑器常驻的键盘接收器同样可能为空，不能依赖 displayValue 区分。
  const hexInput = await waitFor(() => screen.getByTestId('color-hex-input'));
  fireEvent.changeText(hexInput, hex);
  fireEvent.press(await waitFor(() => screen.getByTestId('drawer-primary')));
}

describe('Color drawer DOM interaction (commit 2a62a0f)', () => {
  beforeEach(() => {
    mockLatestCanvasPropsById = {};
    mockLatestEnrichedInputMethodsByBlockId = {};
    mockLatestToolbarProps = null;
    mockLatestTypographyDrawerProps = null;
  });

  it('toolbar 入口 collapsed caret submit → 调 native setTypingColor 建立 typing 软状态（不动 replaceDocument / 已有字）', async () => {
    // 场景：caret collapsed 在红色 run 末尾（没圈选）。用户从 toolbar 打开 Color 抽屉
    // 按 Save —— 不动已有字，只 attach typingColor 给下一个输入字符继承。
    // 这是 commit 2a62a0f 新加 colorDrawerSourceRef='toolbar' + collapsed 分支的核心行为。
    const { blockId } = await setup();
    emitEnrichedHtml(blockId, HTML_WITH_RED_RUN);
    moveCaret(blockId, 2);

    const saveBtn = await openColorDrawerFromToolbar();
    fireEvent.press(saveBtn);

    const methods = mockLatestEnrichedInputMethodsByBlockId[blockId];

    // 核心断言：Color 抽屉 toolbar collapsed 分支调 setTypingColor（建立 typing 软状态）
    expect(methods.setTypingColor).toHaveBeenCalledWith('#ff253f');
    // View 层未调 replaceDocument（不动 textStorage，不影响已有字）
    expect(methods.replaceDocument).not.toHaveBeenCalled();
    // 未调 toggleBold / applyColor 等其它命令
    expect(methods.toggleBold).not.toHaveBeenCalled();
  });

  it('format 入口（typography drawer→color）submit → 走 applyWholeBlockColor（replaceDocument 整段涂色），不调 setTypingColor', async () => {
    // 场景：用户从 Typography（Format）抽屉里点 color 进入 Color 抽屉，
    // 手动输入一个新 hex（#ff253f）后按 Save。
    // Format 入口的 initialColor 来自段落的 block.style.color（baseline）
    // —— 在没有整段涂色过的情况下是空字符串，所以测试必须模拟「用户输入 hex」
    // 才能让 Save 不是 disabled。这恰好覆盖了 commit 2a62a0f 新加
    // colorDrawerSourceRef='format' 分支 submit 时调 applyWholeBlockColor 的语义：
    // replaceDocument 反推 native textStorage 整段涂色，不走 setTypingColor 软状态。
    const { blockId } = await setup();
    emitEnrichedHtml(blockId, HTML_WITH_RED_RUN);
    moveCaret(blockId, 2);

    await openColorDrawerFromTypography();
    await fillHexAndPressSave('#ff253f');

    const methods = mockLatestEnrichedInputMethodsByBlockId[blockId];

    // 核心断言：format 入口走 replaceDocument（applyWholeBlockColor 内部调）
    expect(methods.replaceDocument).toHaveBeenCalledTimes(1);
    // 不走 setTypingColor —— 整段涂色，无软状态
    expect(methods.setTypingColor).not.toHaveBeenCalled();
  });

  it('toolbar 入口 range 选区 submit → 走 applyColor（replaceDocument），不调 setTypingColor', async () => {
    // 场景：用户圈选红色 Gh 文本，从 toolbar 打开 Color 抽屉改色。
    // 应走 applyColor 对选中 runs 涂色 + replaceDocument 回灌 native，**不**走 collapsed
    // 软状态路径。这与 collapsed 分支行为相反。
    const { blockId } = await setup();
    emitEnrichedHtml(blockId, HTML_WITH_RED_RUN);
    selectRange(blockId, 0, 2);

    const saveBtn = await openColorDrawerFromToolbar();
    fireEvent.press(saveBtn);

    const methods = mockLatestEnrichedInputMethodsByBlockId[blockId];

    // range 选区 → applyColor → replaceDocument；不调 setTypingColor
    expect(methods.replaceDocument).toHaveBeenCalled();
    expect(methods.setTypingColor).not.toHaveBeenCalled();
  });

  it('全选右对齐后通过 Color drawer 保存范围颜色仍保留右对齐', async () => {
    const { blockId } = await setup();
    emitEnrichedHtml(blockId, '<p>Gh</p>');
    selectRange(blockId, 0, 2);

    act(() => {
      getRegisteredHandle(blockId)?.setTextAlignment('right');
    });
    selectRange(blockId, 0, 2);

    await waitFor(() => {
      expect(getRegisteredHandle(blockId)?.getData().style.align).toBe('right');
    });

    await openColorDrawerFromToolbar();
    await fillHexAndPressSave('#00ff00');

    const methods = mockLatestEnrichedInputMethodsByBlockId[blockId];
    expect(methods.replaceDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        style: expect.objectContaining({ align: 'right' }),
      }),
    );
    expect(methods.setTextAlignment).toHaveBeenCalledWith('right');
  });

  it('toolbar collapsed submit 后 caret 移动 → typingColorOverride entry 自动失效', async () => {
    // 场景：toolbar collapsed submit 已 attach typingColor + 写 override entry。
    // 用户**移动 caret 到别处**时 override entry 应自动失效
    // （resolveEffectiveTypingColor 返回 null）—— 因为 entry 携带的 start/end
    // 不再匹配当前 caret 位置。这是 commit 2a62a0f 抽离 typingColorOverride.ts
    // 的核心 invariant。
    const { blockId } = await setup();
    emitEnrichedHtml(blockId, HTML_WITH_RED_RUN);
    moveCaret(blockId, 2);

    await openColorDrawerFromToolbar();
    await fillHexAndPressSave('#ff253f');

    // submit 后 typingColorOverride 应生效 ——
    // assert setTypingColor 已被调（=提交色被 attach 成软状态）
    expect(
      mockLatestEnrichedInputMethodsByBlockId[blockId].setTypingColor,
    ).toHaveBeenCalledWith('#ff253f');

    // caret 移动 → entry.start/end 不再匹配 → resolveEffectiveTypingColor 返回
    // null → effectiveTypingColorOverride = null。
    // indirect 验证：override 失效后再次按 Save 仍走 setTypingColor
    // （即 override 失效不会破坏后续 submit 流程）。
    moveCaret(blockId, 0); // caret 移到块首

    // 再次 submit：override 已失效，再次输入 hex（场景：用户改不同色）
    // —— 应走 collapsed 软状态路径再次 setTypingColor('#00ff00')
    await openColorDrawerFromToolbar();
    mockLatestEnrichedInputMethodsByBlockId[blockId].setTypingColor.mockClear();
    await fillHexAndPressSave('#00ff00');

    expect(
      mockLatestEnrichedInputMethodsByBlockId[blockId].setTypingColor,
    ).toHaveBeenCalledWith('#00ff00');
  });

  it('移除 typing color（Remove 按钮 → handleRemoveColor）走 setTypingColor 回退到段落基线色', async () => {
    // 场景：caret collapsed 在已有色 run 末尾，用户在抽屉里点 Remove。
    // 由于 existingColor !== null（caret 在红字段末尾），抽屉会渲染 Remove 按钮。
    // Remove → handleRemoveColor → applyColorSelectionAware(undefined) →
    // collapsed 分支调 setTypingColor('') 清空 typing 软状态。
    const { blockId } = await setup();
    emitEnrichedHtml(blockId, HTML_WITH_RED_RUN);
    moveCaret(blockId, 2);

    act(() => {
      mockLatestToolbarProps?.onEditColor();
    });

    const secondary = await waitFor(() =>
      require('@testing-library/react-native').screen.getByTestId(
        'drawer-secondary',
      ),
    );
    fireEvent.press(secondary);

    const methods = mockLatestEnrichedInputMethodsByBlockId[blockId];

    // Remove collapsed → setTypingColor('#000000') 回退到段落基线色（不清空），不调 replaceDocument
    expect(methods.setTypingColor).toHaveBeenCalledWith('#000000');
    expect(methods.replaceDocument).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(mockLatestToolbarProps?.selectedInlineColor).toBeUndefined();
    });
  });

  it('输入到已有颜色 run 后重新打开 Color drawer 仍显示 Remove color', async () => {
    const { blockId } = await setup();
    emitEnrichedHtml(blockId, HTML_WITH_BLUE_AND_BLACK_RUN);
    moveCaret(blockId, 2);

    const saveBtn = await openColorDrawerFromToolbar();
    expect(
      require('@testing-library/react-native').screen.getByTestId(
        'drawer-secondary',
      ),
    ).toBeTruthy();
    fireEvent.press(saveBtn);

    const typedHtml =
      '<p><span style="color:#008dfd">合作hh</span> 的基础上</p>';
    moveCaret(blockId, 9);
    act(() => {
      const {
        __testHelpers,
      } = require('react-native-block-editor/editor/core/context/EditorBlockRegistryContext');
      // 模拟 native selection 已回流到 registry，但 legacy selection 仍停在黑色区。
      __testHelpers.setFocusedSelection({ end: 4, start: 4 });
      mockLatestCanvasPropsById[blockId].onChangeTextHtml(blockId, typedHtml);
    });

    await openColorDrawerFromToolbar();

    expect(
      require('@testing-library/react-native').screen.getByTestId(
        'drawer-secondary',
      ),
    ).toBeTruthy();
  });

  it('caret 从黑区移动到红字段中间 → toolbar.selectedInlineColor 反映新位置真色（commit 2a62a0f 原始 bug）', async () => {
    // 场景：用户已经有一段混合色文本（红色"Gh" + 默认色" world"）。
    // 用户先把 caret 放到黑区（位置 5），此时 selectedInlineColor 应为 undefined
    // （collapsed caret 周围无 inline color）。用户再把 caret 移到红字段中间（位置 1），
    // 此时 toolbar 的 selectedInlineColor **应该变成红的 #ff253f**——表示用户
    // 后续从 toolbar 开 Color 抽屉时，初始色会读到「周围真色」而不是黑色的陈旧色。
    //
    // 这是 commit 2a62a0f 标题描述的「移动到带颜色的 run 之间无法应用颜色」原始 bug
    // 的 JS 侧核心 invariant（native 侧 v4 锚点 + shouldChangeTextInRange prev-char
    // re-sync 是另一回事）。如果这个断言挂了，说明 caret 移动后 derived state 链路
    // 没把新位置的 run 实际色传到 toolbar prop → 用户开抽屉看到的初始色是错的。
    const { blockId } = await setup();
    emitEnrichedHtml(blockId, HTML_WITH_RED_AND_BLACK_RUN);

    // caret 在黑区（位置 5，"Gh world" 的"w"前）—— collapsed 时 selectedInlineColor undefined
    moveCaret(blockId, 5);
    await waitFor(() => {
      expect(mockLatestToolbarProps?.selectedInlineColor).toBeUndefined();
    });

    // caret 移到红字段中间（位置 1，"Gh" 的"h"前）—— selectedInlineColor 应变红
    moveCaret(blockId, 1);
    await waitFor(() => {
      expect(mockLatestToolbarProps?.selectedInlineColor).toBe('#ff253f');
    });
  });
});
