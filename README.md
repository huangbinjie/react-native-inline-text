# Native rich text for React Native

| Package | What it provides |
| --- | --- |
| [React Native Inline Text](./packages/react-native-inline-text) | Native multiline rich-text input and read-only rendering for iOS and Android |
| [React Native Block Editor](./packages/react-native-block-editor) | Document blocks, formatting commands, selection, undo and redo, and an extensible read-only renderer |

Try the [formatting playground](https://huangbinjie.github.io/react-native-inline-text/).

## Install from GitHub

Each package is installed from its directory. If you use Block Editor, pin both packages to the same commit.

```sh
ref=COMMIT_SHA
pnpm add "github:huangbinjie/react-native-inline-text#$ref&path:/packages/react-native-inline-text"

# Add this if your app uses the document editor.
pnpm add "github:huangbinjie/react-native-inline-text#$ref&path:/packages/react-native-block-editor"
```

On iOS, install CocoaPods dependencies after updating the packages and rebuild the app.

## Development

Run `pnpm install --frozen-lockfile` at the repository root. See the [Inline Text native tests](./packages/react-native-inline-text/README.md#run-the-ios-regression-tests) and the [Block Editor iOS example](./packages/react-native-block-editor/README.md#run-the-ios-example).

Both packages are available under the [MIT License](./LICENSE).
