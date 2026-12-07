jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const Reanimated = {
    View: 'View',
    Text: 'Text',
    Image: 'Image',
    ScrollView: 'ScrollView',
    createAnimatedComponent: component => component,
    useSharedValue: value => ({ value }),
    // 模块级共享值（如 sortable-grid/dragGate 的拖拽门控）：测试环境仅需 .value 读写
    makeMutable: value => ({ value }),
    useDerivedValue: fn => ({ value: fn() }),
    useAnimatedStyle: fn => fn(),
    useAnimatedProps: fn => fn(),
    useAnimatedReaction: (prepare, react) => {
      react(prepare());
      return () => {};
    },
    useAnimatedGestureHandler: () => ({}),
    useAnimatedScrollHandler: () => ({}),
    useComposedEventHandler: handlers => ({ handlers }),
    // Match the real hook: focus effects depend on a stable ref identity.
    useAnimatedRef: () => React.useRef(null),
    useFrameCallback: () => ({ setActive: jest.fn() }),
    useScrollOffset: () => ({ value: 0 }),
    scrollTo: jest.fn(),
    LinearTransition: { duration: () => undefined },
    useWorkletCallback: fn => fn,
    withTiming: value => value,
    withSpring: value => value,
    withDelay: (_delay, value) => value,
    withRepeat: value => value,
    withSequence: (...values) => values[values.length - 1],
    withDecay: value => value,
    cancelAnimation: () => {},
    interpolateColor: (_value, _inputRange, outputRange) =>
      outputRange?.[0] ?? 'transparent',
    addWhitelistedNativeProps: jest.fn(),
    runOnJS: fn => fn,
    runOnUI: fn => fn,
    Easing: {
      linear: () => {},
      ease: () => {},
      quad: () => {},
      in: fn => fn,
      out: fn => fn,
      inOut: fn => fn,
      bezier: () => {},
    },
  };

  return {
    __esModule: true,
    default: Reanimated,
    ...Reanimated,
  };
});

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: fn => fn,
  scheduleOnUI: (fn, ...args) => fn(...args),
  runOnJS: fn => fn,
  runOnUI: fn => fn,
  runOnUISync: (fn, ...args) => fn(...args),
  runOnUIAsync: fn => fn,
  executeOnUIRuntimeSync: fn => fn,
}));

jest.mock('react-native-device-info', () => ({
  getUniqueId: jest.fn(() => 'mock-device-id'),
  getVersion: jest.fn(() => '1.0.0'),
  getReadableVersion: jest.fn(() => '1.0.0.1'),
  isEmulatorSync: jest.fn(() => false),
  isTablet: jest.fn(() => false),
  getModel: jest.fn(() => 'Mock Device'),
  getSystemName: jest.fn(() => 'iOS'),
  getSystemVersion: jest.fn(() => '15.0'),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');

  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 320, height: 640 };

  const SafeAreaInsetsContext = React.createContext(insets);
  const SafeAreaFrameContext = React.createContext(frame);

  return {
    SafeAreaInsetsContext,
    SafeAreaFrameContext,
    SafeAreaProvider: ({ children, initialMetrics }) =>
      React.createElement(
        SafeAreaFrameContext.Provider,
        { value: initialMetrics?.frame ?? frame },
        React.createElement(
          SafeAreaInsetsContext.Provider,
          { value: initialMetrics?.insets ?? insets },
          children,
        ),
      ),
    SafeAreaConsumer: SafeAreaInsetsContext.Consumer,
    SafeAreaView: ({ children, ...props }) =>
      React.createElement(View, props, children),
    initialWindowMetrics: {
      frame,
      insets,
    },
    useSafeAreaInsets: jest.fn(() => React.useContext(SafeAreaInsetsContext)),
    useSafeAreaFrame: jest.fn(() => React.useContext(SafeAreaFrameContext)),
  };
});

jest.mock('react-native-paper', () => {
  const React = require('react');
  const { Text, View } = require('react-native');

  const MockText = ({ children, ...props }) =>
    React.createElement(Text, props, children);

  const MockTextInput = Object.assign(
    ({ children, right, testID = 'text-input', ...props }) => {
      return React.createElement(
        View,
        { testID, ...props },
        children,
        right || null,
      );
    },
    {
      Icon: ({ icon, name }) =>
        React.createElement(
          View,
          { testID: name ? `icon-${name}` : 'text-input-icon' },
          typeof icon === 'function' ? icon() : null,
        ),
    },
  );

  const MockButton = ({ children, icon, testID = 'button', ...props }) => {
    const renderedIcon =
      typeof icon === 'function'
        ? icon({ color: props.textColor || 'black' })
        : null;

    return React.createElement(
      View,
      { testID, ...props },
      renderedIcon,
      React.createElement(Text, null, children),
    );
  };

  const MockIconButton = ({ icon, testID = 'icon-button', iconColor, size }) =>
    React.createElement(
      View,
      { testID },
      typeof icon === 'function'
        ? icon({ color: iconColor || 'black', size: size || 24 })
        : null,
    );

  const MockActivityIndicator = ({ testID = 'activity-indicator' }) =>
    React.createElement(View, { testID });

  const MockProgressBar = ({ testID = 'progress-bar' }) =>
    React.createElement(View, { testID });

  return {
    ...jest.requireActual('react-native-paper'),
    Text: MockText,
    TextInput: MockTextInput,
    Button: MockButton,
    IconButton: MockIconButton,
    ActivityIndicator: MockActivityIndicator,
    ProgressBar: MockProgressBar,
    Icon: ({ name }) => React.createElement(View, { testID: `icon-${name}` }),
    Provider: ({ children }) => children,
    PaperProvider: ({ children }) => children,
  };
});

jest.mock('@react-navigation/native', () => {
  // NavigationContext 必须导出真实 React context：生产代码用 useContext(NavigationContext)
  // 安全读 navigation（useNavigation 在无 provider 时会抛错，不能用于可选场景）。
  // 不导出会让所有 import 该常量（而非 useNavigation）的组件在测试里读不到值。
  const React = require('react');
  return {
    NavigationContext: React.createContext(undefined),
    NavigationContainer: ({ children }) => children,
    useNavigation: () => ({
      navigate: jest.fn(),
      dispatch: jest.fn(),
      goBack: jest.fn(),
      setOptions: jest.fn(),
      addListener: jest.fn(() => jest.fn()),
      isFocused: jest.fn(() => true),
    }),
    useRoute: jest.fn(() => ({
      params: {},
      key: 'test-key',
      name: 'test-route',
    })),
    useFocusEffect: jest.fn(),
    useIsFocused: jest.fn(() => true),
    DefaultTheme: {},
    DarkTheme: {},
    createNavigationContainerRef: jest.fn(() => ({
      current: { navigate: jest.fn() },
      navigate: jest.fn(),
      isReady: jest.fn(() => true),
      getRootState: jest.fn(() => undefined),
      addListener: jest.fn(() => jest.fn()),
      removeListener: jest.fn(),
    })),
  };
});

jest.mock('@react-navigation/stack', () => ({
  createStackNavigator: () => ({
    Navigator: () => {
      throw new Error(
        'Provide a controlled @react-navigation/stack mock for navigator rendering.',
      );
    },
    Screen: () => {
      throw new Error(
        'Provide a controlled @react-navigation/stack mock for screen rendering.',
      );
    },
  }),
}));

jest.mock('@react-navigation/elements', () => {
  const React = require('react');
  return {
    HeaderHeightContext: React.createContext(undefined),
  };
});

jest.mock('@react-native-clipboard/clipboard', () =>
  require('@react-native-clipboard/clipboard/jest/clipboard-mock'),
);

jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(() => Promise.resolve({ didCancel: true })),
  launchCamera: jest.fn(() => Promise.resolve({ didCancel: true })),
}));

jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAwareScrollView: ({ children }) => children,
  KeyboardStickyView: ({ children }) => children,
  KeyboardProvider: ({ children }) => children,
  useKeyboardHandler: jest.fn(),
  KeyboardController: {
    setInputMode: jest.fn(),
    setDefaultMode: jest.fn(),
  },
}));

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  return {
    GestureHandlerRootView: View,
    State: {},
    GestureDetector: ({ children }) => children,
    Gesture: {},
    usePanGesture: () => ({}),
    useTapGesture: () => ({}),
    useLongPressGesture: () => ({}),
    usePinchGesture: () => ({}),
    useRotationGesture: () => ({}),
    useFlingGesture: () => ({}),
    useNativeGesture: () => ({}),
    useManualGesture: () => ({}),
    useHoverGesture: () => ({}),
    useCompetingGestures: () => ({}),
    useExclusiveGestures: () => ({}),
    useSimultaneousGestures: () => ({}),
    Swipeable: View,
    DrawerLayout: View,
    PanGestureHandler: View,
    TapGestureHandler: View,
    LongPressGestureHandler: View,
    PinchGestureHandler: View,
    RotationGestureHandler: View,
    FlingGestureHandler: View,
    NativeViewGestureHandler: View,
    ForceTouchGestureHandler: View,
    TouchableOpacity: View,
    TouchableHighlight: View,
    TouchableWithoutFeedback: ({ children }) => children,
    BaseButton: View,
    RectButton: View,
    BorderlessButton: View,
    PureNativeButton: View,
  };
});

jest.mock('react-native-inline-text', () => require('./inlineTextMock'));

require('react-i18next').setI18n(require('@package-test/i18n').rteI18n);
