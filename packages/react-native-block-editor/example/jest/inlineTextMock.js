const React = require('react');
const { Text, View } = require('react-native');

exports.RichTextInput = ({ ref, ...props }) => {
  React.useImperativeHandle(
    ref,
    () => ({
      applyStyle: jest.fn(),
      blur: jest.fn(),
      flushEdits: jest.fn(async () => {}),
      focus: jest.fn(),
      replaceContent: jest.fn(),
      setCaretFromPoint: jest.fn(),
      setSelection: jest.fn(),
    }),
    [],
  );
  return <View {...props} testID={props.testID ?? 'mock-inline-rich-input'} />;
};

function textStyle(style) {
  const {
    bold,
    italic,
    underline,
    strikethrough,
    superscript,
    subscript,
    ...rest
  } = style ?? {};
  return {
    ...Object.fromEntries(
      Object.entries(rest).filter(([, value]) => value !== undefined),
    ),
    ...(bold === undefined ? {} : { fontWeight: bold ? '700' : '400' }),
    ...(italic === undefined
      ? {}
      : { fontStyle: italic ? 'italic' : 'normal' }),
    ...(underline !== undefined || strikethrough !== undefined
      ? {
          textDecorationLine:
            [underline && 'underline', strikethrough && 'line-through']
              .filter(Boolean)
              .join(' ') || 'none',
        }
      : {}),
    ...(superscript ? { verticalAlign: 'super' } : {}),
    ...(subscript ? { verticalAlign: 'sub' } : {}),
  };
}

exports.RichText = ({
  content,
  defaultStyle,
  onLinkPress,
  ref,
  style,
  ...props
}) => {
  React.useImperativeHandle(
    ref,
    () => ({ measureInWindow: jest.fn(), measureLayout: jest.fn() }),
    [],
  );
  const links =
    content.annotations?.filter(annotation => annotation.kind === 'link') ?? [];
  const boundaries = new Set([0, content.text.length]);
  for (const { range } of [...content.styles, ...links]) {
    boundaries.add(range.start);
    boundaries.add(range.end);
  }
  const offsets = [...boundaries].sort((a, b) => a - b);
  const spans = offsets.slice(0, -1).map((start, i) => {
    const span = content.styles.find(
      ({ range }) => range.start <= start && start < range.end,
    );
    return (
      <Text
        key={start}
        style={{ ...textStyle(defaultStyle), ...textStyle(span?.style) }}
      >
        {content.text.slice(start, offsets[i + 1])}
      </Text>
    );
  });
  const children = [];
  for (let i = 0; i < spans.length; ) {
    const link = links.find(({ range }) => range.start === offsets[i]);
    if (!link) {
      children.push(spans[i++]);
      continue;
    }
    const end = offsets.indexOf(link.range.end);
    children.push(
      <Text
        key={link.id}
        accessibilityRole="link"
        onPress={() => onLinkPress?.(link)}
      >
        {spans.slice(i, end)}
      </Text>,
    );
    i = end;
  }
  return (
    <Text
      {...props}
      content={content}
      defaultStyle={defaultStyle}
      onLinkPress={onLinkPress}
      style={[textStyle(defaultStyle), style]}
      testID={props.testID ?? 'mock-inline-rich-text'}
    >
      {children}
    </Text>
  );
};
