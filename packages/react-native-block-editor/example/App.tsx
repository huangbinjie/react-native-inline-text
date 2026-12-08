/**
 * @author 黄斌杰 <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-07
 * @description Exercise the installed RTE package in a standard React Native app.
 */
import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { I18nextProvider } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  RichTextEditor,
  type RichTextEditorHandle,
  RichTextRenderer,
  RteDefinitionsProvider,
  RtePortalHost,
  defaultEditorWidgetDefinitions,
  rteI18n,
} from 'react-native-block-editor';
import { RteEditorUiProvider } from 'react-native-block-editor/controls';
import { exampleEditorUi } from './controls/ExampleControls';

const initial = JSON.stringify({
  root: {
    type: 'root',
    children: [
      {
        type: 'katana-paragraph',
        children: [{ type: 'extended-text', text: 'The reading room' }],
      },
      {
        type: 'katana-paragraph',
        children: [
          {
            type: 'extended-text',
            text: 'Add a note or try formatting this line.',
          },
        ],
      },
    ],
  },
});

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.button}
    >
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

function DocumentExample() {
  const editor = useRef<RichTextEditorHandle>(null);
  const [body, setBody] = useState(initial);
  const [editing, setEditing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (!editor.current || saving) return;
    setSaving(true);
    setError('');
    try {
      setBody(await editor.current.prepareSave());
      setEditing(false);
    } catch {
      setError('Could not save. The editor is still open.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {editing ? 'Edit document' : 'Preview'}
        </Text>
        {editing ? (
          <>
            <Action
              label="Undo"
              onPress={() => {
                editor.current?.undo();
              }}
            />
            <Action
              label="Redo"
              onPress={() => {
                editor.current?.redo();
              }}
            />
            <Action
              label={saving ? 'Saving…' : 'Save'}
              onPress={() => {
                void save();
              }}
            />
          </>
        ) : (
          <Action
            label="Edit saved document"
            onPress={() => setEditing(true)}
          />
        )}
      </View>
      {!!error && <Text accessibilityRole="alert">{error}</Text>}
      <RtePortalHost>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          {editing ? (
            <RichTextEditor
              ref={editor}
              initialBodyJson={body}
              autoFocusEmpty={false}
            />
          ) : (
            <RichTextRenderer bodyJson={body} />
          )}
        </ScrollView>
      </RtePortalHost>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardProvider>
        <PaperProvider>
          <NavigationContainer>
            <I18nextProvider i18n={rteI18n}>
              <RteDefinitionsProvider
                definitions={defaultEditorWidgetDefinitions}
              >
                <RteEditorUiProvider value={exampleEditorUi}>
                  <DocumentExample />
                </RteEditorUiProvider>
              </RteDefinitionsProvider>
            </I18nextProvider>
          </NavigationContainer>
        </PaperProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  screen: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#ddd',
  },
  title: { flex: 1, fontWeight: '600', fontSize: 17, color: '#151515' },
  content: { padding: 16, flexGrow: 1 },
  button: {
    borderRadius: 8,
    backgroundColor: '#eee',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  buttonLabel: { color: '#151515' },
});
