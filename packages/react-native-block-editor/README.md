# React Native Block Editor

A native block rich-text editor and read-only renderer with an extensible Widget Registry. The preview targets React Native 0.88, React 19.3 and the iOS New Architecture.

The default profile includes native text editing, paragraphs, headings, lists, quotes, formatting and ordinary links. Applications register their own block widgets and own document persistence. An optional error provider can override the default native Alert.

## Install from GitHub

Pin both packages to the same commit that includes the block editor. pnpm supports installing the editor from its subdirectory.

```sh
ref=REVIEWED_COMMIT_SHA
pnpm add "github:huangbinjie/react-native-inline-text#$ref&path:/packages/react-native-inline-text" \
  "github:huangbinjie/react-native-inline-text#$ref&path:/packages/react-native-block-editor"
```

Install the native peers listed in each manifest in the consuming app. Then install CocoaPods dependencies and rebuild iOS. For npm, clone the repository and pack both packages locally as shown below.

## Run the iOS example

The example installs the RTE tarball from this directory. It keeps the saved document in memory for the edit, preview and reopen flow. Use Ruby 3.4 for the CocoaPods setup.

```sh
# From the repository root, pack the native input alongside the block editor.
npm pack ./packages/react-native-inline-text --ignore-scripts --pack-destination packages/react-native-block-editor
cd packages/react-native-block-editor
npm pack --ignore-scripts
cd example
node scripts/lock-local-packs.cjs
npm ci
npm exec -- tsc --noEmit
npm exec -- jest --runInBand --no-watchman
bundle install
bundle exec pod install --project-directory=ios
npm run ios
```

The example uses React Native Gesture Handler, Keyboard Controller, React Native Paper, React Navigation and the exported English i18next instance. Its Babel and Metro configs enable Worklets and SVG imports. In the input library repository the example installs the native package packed from the same checkout.

## Connect an editor

Use `RteDefinitionsProvider` with `defaultEditorWidgetDefinitions` and any application widgets. Place the editable surface under `RtePortalHost`. Supply `bodyJson` to `RichTextRenderer` for read-only preview. The example shows the provider tree.

Import editors, renderers, and providers from `react-native-block-editor`. Custom widgets can import their registration helpers and hooks from `react-native-block-editor/runtime`. The package also declares explicit `/editor/` subpaths for hosts that use lower-level editor modules. Use `react-native-block-editor/viewport` to coordinate progressive rendering, or supply a tail component through `RteProgressiveTailProvider` when the host owns viewport tracking. Hosts can supply a recent-colors store through `RteRecentColorsProvider`.

Read `await editorRef.current.prepareSave()` before saving a document. Call it from the save action so native input and pending widget changes are committed. Pass that JSON back as `initialBodyJson` when opening the editor again.

Hosts can compose `textNodeDefinitions` from `react-native-block-editor/text` and use `parsePasteHtmlToBlocks` to map pasted elements to host-owned blocks. Use `RteEditorUiProvider` from `react-native-block-editor/controls` to mount your toolbar, Format panel, link and color editors, and block picker. Text controls receive selection-aware formatting commands, and picker slots receive the editor’s save or insert callbacks. The editable surface can run without these optional controls.

```tsx
<RteErrorProvider showError={({ title, description }) => toast(title, description)}>
  <RteDefinitionsProvider definitions={defaultEditorWidgetDefinitions}>
    <RteEditorUiProvider value={{ TextControls: MyTextControls }}>
      <RtePortalHost>
        <RichTextEditor ref={editorRef} initialBodyJson={bodyJson} />
      </RtePortalHost>
    </RteEditorUiProvider>
  </RteDefinitionsProvider>
</RteErrorProvider>
```

## Documentation

- [Architecture and widget boundaries](./docs/editor-architecture.md)
- [Document compatibility, editor interactions, and native input](./docs/rich-text-editor/README.md)
- [Dynamic font registration](./docs/fonts/RTE%E5%8A%A8%E6%80%81%E5%AD%97%E4%BD%93%E6%B3%A8%E5%86%8C%E6%9C%BA%E5%88%B6.md)

## Candidate status

The standalone host keeps recent colors in memory and logs locally. See the [file inventory](./RELEASE-INVENTORY.json) and [release checklist](./RELEASE-CHECKLIST.md).

## License

React Native Block Editor is available under the [MIT License](./LICENSE). The bundled SVGs retain their [Lucide notice](./src/assets/licenses/LICENSE.txt) and [Feather notice](./src/assets/licenses/FEATHER-LICENSE.txt).

### Block drag previews

Unscaled blocks retain the grab point. Blocks taller than one third of the viewport use a centered 60% preview clipped to that height. The entire block moves on drop.

Install both packages from the same revision and rebuild the native app (including CocoaPods on iOS). The autolinked inline text package registers `RTEDragSnapshotView` on iOS and Android. No application view manager or blur library is required.
