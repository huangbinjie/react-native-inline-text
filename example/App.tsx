import { useRef, useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RichText, RichTextInput } from 'react-native-inline-text';
import type {
  InlineStyle,
  RichTextInputHandle,
  StyledText,
  TextEdit,
  TextSelectionState,
} from 'react-native-inline-text';

const defaultStyle: InlineStyle = { color: '#151922' };

const initial: StyledText = {
  text: 'Edit this text ✨\nTry formatting across a line break.',
  styles: [
    { range: { start: 0, end: 4 }, style: { bold: true, fontSize: 28 } },
    { range: { start: 5, end: 14 }, style: { backgroundColor: '#FFE088FF', color: '#503317' } },
  ],
};

function applyEdit(content: StyledText, edit: TextEdit): StyledText {
  const { start, end } = edit.range;
  const slice = (from: number, to: number, offset = 0) =>
    content.styles.flatMap(({ range, style }) => {
      const left = Math.max(range.start, from);
      const right = Math.min(range.end, to);
      return left < right ? [{ range: { start: left + offset, end: right + offset }, style }] : [];
    });

  if (edit.kind === 'replace') {
    const { text, styles } = edit.inserted;
    return {
      text: content.text.slice(0, start) + text + content.text.slice(end),
      styles: [
        ...slice(0, start),
        ...styles.map(({ range, style }) => ({
          range: { start: range.start + start, end: range.end + start },
          style,
        })),
        ...slice(end, content.text.length, start + text.length - end),
      ],
    };
  }

  const patched: { range: { start: number; end: number }; style: InlineStyle }[] = [];
  const addSpan = (left: number, right: number, style: InlineStyle) => {
    const updated = Object.fromEntries(
      Object.entries({ ...style, ...edit.patch }).filter(([, value]) => value != null),
    );
    if (left < right && Object.keys(updated).length) {
      patched.push({ range: { start: left, end: right }, style: updated });
    }
  };
  let position = start;
  for (const { range, style } of slice(start, end)) {
    addSpan(position, range.start, {});
    addSpan(range.start, range.end, style);
    position = range.end;
  }
  addSpan(position, end, {});
  return { ...content, styles: [...slice(0, start), ...patched, ...slice(end, content.text.length)] };
}

export default function App() {
  const input = useRef<RichTextInputHandle>(null);
  const [preview, setPreview] = useState(initial);
  const [selection, setSelection] = useState<TextSelectionState>();
  const active = (key: 'bold' | 'italic' | 'underline' | 'strikethrough') => {
    const value = selection?.styles[key];
    return value?.kind === 'uniform' && value.value === true;
  };

  return (
    <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={styles.page}>
      <Text style={styles.heading}>Inline Text</Text>
      <View style={styles.toolbar}>
        {(['bold', 'italic', 'underline', 'strikethrough'] as const).map(key => (
          <Button key={key} title={key} onPress={() => input.current?.applyStyle({ [key]: !active(key) })} />
        ))}
        <Button title="Blue" onPress={() => input.current?.applyStyle({ color: '#305EB2' })} />
        <Button title="Highlight" onPress={() => input.current?.applyStyle({ backgroundColor: '#FFE088C0' })} />
        <Button title="28 pt" onPress={() => input.current?.applyStyle({ fontSize: 28 })} />
        <Button title="Select all" onPress={() => {
          input.current?.setSelection({ start: 0, end: preview.text.length });
        }} />
        <Button title="Reset" onPress={() => {
          input.current?.replaceContent(initial, { start: 0, end: 0 });
        }} />
      </View>
      <RichTextInput
        ref={input}
        testID="rich-text-input"
        initialContent={initial}
        defaultStyle={defaultStyle}
        selectionColor="#3379F7"
        onChange={({ edit }) => setPreview(content => applyEdit(content, edit))}
        onContentReplace={({ content }) => setPreview(content)}
        onSelectionStateChange={setSelection}
        style={styles.input}
      />
      <Text style={styles.heading}>Preview</Text>
      <RichText content={preview} defaultStyle={defaultStyle} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, paddingTop: 76, gap: 16, backgroundColor: '#FFFFFF', flexGrow: 1 },
  heading: { color: '#151922', fontSize: 21, fontWeight: '600' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  input: { minHeight: 48, padding: 8, borderWidth: 1, borderColor: '#9CA7B7', borderRadius: 8 },
});
