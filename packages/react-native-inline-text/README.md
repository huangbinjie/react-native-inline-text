# React Native Inline Text

A native multiline rich text input and read-only renderer for iOS and Android. The 0.1.0 preview targets React Native 0.88 with Fabric.

Try the [formatting playground](https://huangbinjie.github.io/react-native-inline-text/).

The full document editor lives in [React Native Block Editor](../react-native-block-editor), a separate package built on Inline Text. It includes block editing, formatting controls, undo and redo, and a read-only renderer.

## Highlights

- **One format for editing and display.** `RichTextInput` and `RichText` share `StyledText`, a plain string with style ranges and optional annotations. Your app can keep its own document model, toolbar, and undo history.
- **Native typography.** Mix font families, sizes, weights, letter spacing, colors, highlights, bold, italic, underline, strikethrough, and superscript or subscript. Set line height and alignment per text region. On iOS, highlights follow the styled text across line wraps and underlines follow the baseline of superscript and subscript.
- **Range-based edit events.** `onChange` reports replacements and style changes with UTF-16 ranges. Native IME composition stays in the input until commit. Await `flushEdits()` before saving the host document.
- **Selection state for your toolbar.** `onSelectionStateChange` reports the effective typing style at the caret and identifies mixed styles in a selection. Set the caret and selection tint with `selectionColor` on iOS and Android API 29+.
- **Stable IDs for links and inline tokens.** Link taps report the host ID. Atomic ranges keep the caret outside tokens such as variables and let users delete them as a unit. Identity annotations carry host IDs in edit payloads for reconciling document runs.
- **Hooks for block editors.** Delegate Enter, Tab, Backspace at the start of a region, and HTML paste to the host. Use a view-local point to place the caret when opening an editor.

## Install from GitHub

Replace `COMMIT_SHA` with the commit you want to pin.

```sh
pnpm add "github:huangbinjie/react-native-inline-text#COMMIT_SHA&path:/packages/react-native-inline-text"
```

On iOS, install CocoaPods dependencies after updating the package, then rebuild the app.

## Data ownership

The host app owns its document format, node identity, metadata, and undo history. The input owns the live text buffer, typing styles, selection, and input-method composition. `StyledText` is a projection of one text region into the component, suitable for rendering or initializing the input.

A host adapter projects a document region into `StyledText`, applies native edits to the host model, and projects it again for external changes such as undo. The adapter can use the changed range to retain IDs and metadata around an edit. Clipboard formats and HTML conversion belong at the boundary.

## Public API

- `RichTextInput` takes initial content and reports `TextChange` operations and selection styles. Its ref exposes `focus`, `blur`, `setSelection`, `applyStyle`, and `replaceContent`.
- `<RichTextInput singleLine />` keeps typed text on one line and pastes plain text with line breaks collapsed to spaces. Use `onKeyboardAction` to handle Enter.
- `<RichTextInput selectionColor="#3379F7" />` sets selection tint and also colors the caret on iOS and Android API 29+. The selection background uses 32% opacity while the caret retains the tint. Omit the prop to inherit the system tint. Set typed text color with `applyStyle({ color })`.
- `RichText` renders a `StyledText` value. Both views size to the content by default and accept React Native view styles.
- Both views accept `defaultStyle` for font family, size, weight, line height and text alignment. `RichText` accepts `numberOfLines` for tail truncation.
- [Type definitions](src/types.ts) and [example app](example/App.tsx).

### Editing semantics

- Ranges are half-open UTF-16 offsets. The string in `StyledText` holds the full text, including line breaks. Style ranges are sorted and non-overlapping. Each range can carry several styles.
- Unspecified inline styles inherit the default style. Colors use sRGB hex values in `#RRGGBB` or `#RRGGBBAA` form. Font size uses logical units (points on iOS).
- Inline backgrounds follow the covered text on each visual line. Empty lines and unused line width stay clear.
- An omitted patch field leaves that style unchanged. `null` removes the inline override and restores inheritance. `false` is an explicit override for a boolean style.
- `applyStyle` uses the current selection by default. An explicit range also becomes the current selection. A non-empty range changes the style of existing text and emits a style edit when those styles change. An empty range updates typing styles and reports selection state. The selection state carries effective values for a toolbar, including mixed styles.
- A replace edit describes the range in the previous committed text and the inserted text with its styles. The inserted style ranges are relative to the inserted string. The event's selection refers to the resulting text.
- Optional annotations carry stable host IDs. A link emits its ID and visible range when pressed. An atomic range snaps selection to its boundaries and deletes as a unit. An identity range preserves the host ID in edit payloads without adding interaction or changing caret placement. Ranges of the same kind cannot overlap, and adjacent ranges with the same kind and ID represent one logical range.
- `setCaretFromPoint(x, y)` positions the caret using the input view's local points and focuses the field. `onFocus` and `onBlur` report actual native focus changes.
- Supplying `onKeyboardAction` delegates Return, Tab, and Backspace at the start of an input to the host. `shiftKey` distinguishes Tab from Shift‑Tab. Omit the callback for normal multiline editing. A committed edit precedes any following action in the event stream.
- `replaceContent` applies text and selection together for host-originated updates such as undo. On success, `onContentReplace` reports the applied content and selection after earlier `onChange` edits and before later ones. Hosts that mirror the input should update their document in `onContentReplace`. The replacement does not emit an `onChange` edit.
- The native input keeps temporary IME composition in its live buffer. Text change events describe committed edits. Before reading the host document for save, await `flushEdits()` to commit marked text and receive its events. Apply edits to the host document in the event handlers so the save reads the updated model.
- Supplying `onPasteHtml` delegates HTML paste to the host with the current selection. Plain-text paste uses the active typing style. The read-only renderer takes the same `StyledText` projection.
- UIKit undo and redo for text input emit replace edits with the restored styles. `replaceContent` discards any active composition and clears the input's UIKit undo history.

## Platform mapping

| Behavior | iOS | Android |
| --- | --- | --- |
| Text and inline styles | `UITextView`, `NSTextStorage`, and attributed text | `EditText`, `Editable`, and character spans. `TextView` for read-only rendering |
| Selection and typing styles | UIKit selection and `typingAttributes` | Android selection and pending styles applied to the inserted range |
| Edit ranges and composition | Text storage edits and UIKit marked text | `TextWatcher`, `InputConnection`, and composing spans |

The typed JavaScript API wraps a private Fabric component spec. Compound commands can carry an encoded payload through the native bridge while callers use typed objects.

## Run the example on iOS

From `packages/react-native-inline-text` with Xcode and the React Native iOS toolchain installed:

```sh
library_dir="$PWD"
archive=$(npm pack --silent)
cd ..
npx --yes @react-native-community/cli@20.2.0 init InlineTextDemo --version 0.88.0 --skip-install
cd InlineTextDemo
npm install "$library_dir/$archive"
cp "$library_dir/example/App.tsx" App.tsx
npm run ios
```

The example applies editing events to its own model and renders that model in the preview. Try selecting all, applying a style, typing with a collapsed selection, and resetting the content.

## Run the iOS regression tests

With Xcode installed and an iOS simulator booted, run `pnpm test:ios` from a checkout. The tests compile the input and read-only native components, exercise UIKit layout and editing, and capture the payloads passed to Fabric through a test emitter. The test app is removed after the run.

For Android, link a local checkout into a React Native example so the library's test sources are available to Gradle. From the example's `android` directory, run `./gradlew :react-native-inline-text:testDebugUnitTest :react-native-inline-text:connectedDebugAndroidTest` with an emulator or device connected.

## Releases

CI runs the typecheck, iOS simulator tests, and package preview on pull requests and pushes to `main`. To release, merge the version change in `package.json` to `main`, then push the matching stable tag, such as `v0.1.1`, on that commit. The release workflow runs CI again, publishes to npm, and then creates the GitHub Release.

For a new npm package, publish the first version from `packages/react-native-inline-text` on the reviewed `main` checkout with `npm publish --access public`. Before tagging the next version, add an [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/) for the GitHub owner `huangbinjie`, repository `react-native-inline-text`, and workflow filename `release.yml`. Allow direct `npm publish` and leave the environment field blank. Publish the first trusted version within two days of creating the configuration.

[React Native Fabric commands](https://reactnative.dev/docs/the-new-architecture/fabric-component-native-commands) · [Android spans](https://developer.android.com/develop/ui/views/text-and-emoji/spans) · [Android InputConnection](https://developer.android.com/reference/android/view/inputmethod/InputConnection)

## License

React Native Inline Text is available under the [MIT License](./LICENSE).
