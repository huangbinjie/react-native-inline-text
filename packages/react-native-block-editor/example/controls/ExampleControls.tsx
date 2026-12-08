/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Example-owned controls exercise the editor's public UI slots.
 */
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  type EditorColorDrawerProps,
  type EditorInsertBlockDrawerProps,
  type EditorLinkDrawerProps,
  type TextControlsProps,
  useTextToolbarState,
} from 'react-native-block-editor/controls';
import { useWidgetRegistry } from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import type { WidgetInsertOption } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';

function Action({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={styles.action}
    >
      <Text>{label}</Text>
    </Pressable>
  );
}
function Panel({
  visible,
  title,
  onClose,
  onDismiss,
  children,
}: React.PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  onDismiss?: () => void;
}>) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={onDismiss}
    >
      <View style={styles.overlay}>
        <View style={styles.panel}>
          <Text style={styles.title}>{title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <Action label="Close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

export function ExampleTextControls({
  commands,
  toolbar,
  visible,
  onClose,
  onSelectAlign,
  onEditColor,
}: TextControlsProps) {
  const state = useTextToolbarState(toolbar);
  return (
    <>
      {toolbar.visible !== false ? (
        <View style={styles.toolbar}>
          <Action
            label="Format"
            onPress={() => toolbar.onEditTypography?.()}
            disabled={state.formattingDisabled}
          />
          <Action
            label="Bold"
            disabled={
              state.formattingDisabled || state.disabledInlineFormats.bold
            }
            onPress={() =>
              state.isCollapsed
                ? state.blockStyleActions?.toggleBlockBold()
                : state.handle?.toggleBold?.()
            }
          />
          <Action
            label="Italic"
            disabled={
              state.formattingDisabled || state.disabledInlineFormats.italic
            }
            onPress={() =>
              state.isCollapsed
                ? state.blockStyleActions?.toggleBlockItalic()
                : state.handle?.toggleItalic?.()
            }
          />
          <Action label="Link" onPress={() => toolbar.onEditLink?.()} />
          <Action label="Color" onPress={() => toolbar.onEditColor?.()} />
          <Action label="Insert" onPress={() => toolbar.onInsertBlock?.()} />
        </View>
      ) : null}
      <Panel visible={visible} title="Format" onClose={onClose}>
        <View style={styles.toolbar}>
          {(['body', 'title', 'heading', 'subheading'] as const).map(preset => (
            <Action
              key={preset}
              label={preset}
              onPress={() => commands.handleSelectTypographyPreset(preset)}
            />
          ))}
        </View>
        <View style={styles.toolbar}>
          {[12, 16, 20, 24, 32].map(size => (
            <Action
              key={size}
              label={`${size} pt`}
              onPress={() => commands.handleSelectTypographyFontSize(size)}
            />
          ))}
        </View>
        <Action
          label="Bold paragraph"
          onPress={commands.handleTypographyToggleBold}
        />
        <Action
          label="Italic paragraph"
          onPress={commands.handleTypographyToggleItalic}
        />
        <Action
          label="Underline paragraph"
          onPress={commands.handleTypographyToggleUnderline}
        />
        <Action
          label="Bullet list"
          onPress={commands.handleToggleTypographyBulletList}
        />
        <Action
          label="Number list"
          onPress={commands.handleToggleTypographyNumberList}
        />
        <Action label="Quote" onPress={commands.handleToggleTypographyQuote} />
        <View style={styles.toolbar}>
          {(['left', 'center', 'right'] as const).map(align => (
            <Action
              key={align}
              label={`Align ${align}`}
              onPress={() => onSelectAlign(align)}
            />
          ))}
        </View>
        <Action label="Text color" onPress={onEditColor} />
      </Panel>
    </>
  );
}

export function ExampleLinkDrawer({
  draft,
  visible,
  onClose,
  onSubmit,
  onRemove,
  hideTextField,
}: EditorLinkDrawerProps) {
  const [url, setUrl] = useState(draft.url);
  const [text, setText] = useState(draft.text);
  useEffect(() => {
    if (visible) {
      setUrl(draft.url);
      setText(draft.text);
    }
  }, [visible, draft]);
  return (
    <Panel visible={visible} title="Link" onClose={onClose}>
      {!hideTextField ? (
        <TextInput
          accessibilityLabel="Link text"
          value={text}
          onChangeText={setText}
          style={styles.input}
        />
      ) : null}
      <TextInput
        accessibilityLabel="Link URL"
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
        style={styles.input}
      />
      <Action
        label="Save link"
        disabled={!url.trim()}
        onPress={() => onSubmit({ ...draft, url, text })}
      />
      {onRemove ? <Action label="Remove link" onPress={onRemove} /> : null}
    </Panel>
  );
}

export function ExampleColorDrawer({
  visible,
  color,
  onChangeColor,
  onClose,
  onSubmit,
  onRemove,
}: EditorColorDrawerProps) {
  return (
    <Panel visible={visible} title="Text color" onClose={onClose}>
      <View style={styles.toolbar}>
        {['#202020', '#C62828', '#1565C0', '#2E7D32'].map(value => (
          <Action
            key={value}
            label={value}
            onPress={() => onChangeColor(value)}
          />
        ))}
      </View>
      <TextInput
        accessibilityLabel="Text color"
        value={color ?? ''}
        onChangeText={onChangeColor}
        autoCapitalize="none"
        style={styles.input}
      />
      <Action
        label="Save color"
        disabled={!color}
        onPress={() => {
          if (color) onSubmit(color);
        }}
      />
      {onRemove ? <Action label="Remove color" onPress={onRemove} /> : null}
    </Panel>
  );
}

export function ExampleInsertDrawer({
  visible,
  onClose,
  onClosed,
  onSelect,
}: EditorInsertBlockDrawerProps) {
  const registry = useWidgetRegistry();
  const [parent, setParent] = useState<WidgetInsertOption | null>(null);
  useEffect(() => {
    if (visible) setParent(null);
  }, [visible]);
  const options = parent?.children ?? registry.getInsertOptions();
  return (
    <Panel
      visible={visible}
      title={parent?.label ?? 'Insert element'}
      onClose={onClose}
      onDismiss={onClosed}
    >
      {parent ? <Action label="Back" onPress={() => setParent(null)} /> : null}
      {options.map(option => (
        <Action
          key={option.key}
          label={option.label}
          onPress={() => {
            if (option.children?.length) setParent(option);
            else {
              onSelect(option.key, option.sourceNode);
              onClose();
            }
          }}
        />
      ))}
    </Panel>
  );
}
export const exampleEditorUi = {
  TextControls: ExampleTextControls,
  LinkDrawer: ExampleLinkDrawer,
  ColorDrawer: ExampleColorDrawer,
  InsertBlockDrawer: ExampleInsertDrawer,
};
const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    paddingVertical: 4,
  },
  action: {
    padding: 10,
    backgroundColor: '#eee',
    borderRadius: 6,
    marginVertical: 2,
  },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0005' },
  panel: { maxHeight: '70%', backgroundColor: '#fff', padding: 20, gap: 8 },
  title: { fontSize: 20, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#aaa',
    borderRadius: 6,
    padding: 10,
    marginVertical: 6,
  },
});
