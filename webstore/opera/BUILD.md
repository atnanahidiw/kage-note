# Building KageNote from source

Only one file in the package is generated: `src/vendor/codemirror.js`, a minified esbuild bundle of the third-party CodeMirror 6 and Lezer libraries plus the readable entry file `src/vendor/codemirror-entry.mjs`. Every other file in the package is hand-written source and is shipped as is. `src/vendor/jsdiff.js` is the unmodified jsdiff library (BSD-3-Clause).

## Environment

- OS: macOS 27.2.1 (build 26B131), Apple silicon (arm64). Any OS with the same Node.js and npm versions gives the same output.
- Node.js: v26.8.2
- npm: 11.19.1
- esbuild: 0.28.2 (installed by npm in step 3)
- zip: Info-ZIP Zip 3.0 (only for re-creating the package)
- No yarn, grunt, webpack or other tools are used.

## Steps

```sh
# 1. Unpack the source archive and enter it
unzip kagenote-source.zip -d kagenote-source
cd kagenote-source

# 2. Create a clean build folder with the entry file
mkdir /tmp/kagenote-build
cp src/vendor/codemirror-entry.mjs /tmp/kagenote-build/
cd /tmp/kagenote-build
npm init -y

# 3. Install the exact package versions (also listed in src/vendor/CODEMIRROR-LICENSES.md)
npm install --no-audit --no-fund \
  esbuild@0.28.2 \
  @codemirror/commands@6.11.1 @codemirror/language@6.13.1 @codemirror/state@6.7.6 \
  @codemirror/streamparser@6.0.0 @codemirror/view@6.43.15 \
  @lezer/common@1.5.5 @lezer/highlight@1.2.5 @lezer/markdown@1.8.1 \
  @marijn/find-cluster-break@1.0.4 crelt@1.0.7 style-mod@4.1.5 w3c-keyname@2.2.8

# 4. Build the bundle
npx esbuild codemirror-entry.mjs --bundle --minify --format=iife \
  --global-name=KageNoteCodeMirror --outfile=codemirror.js

# 5. Compare with the file in the package (must print "identical")
cd -
cmp /tmp/kagenote-build/codemirror.js src/vendor/codemirror.js && echo identical
shasum -a 256 /tmp/kagenote-build/codemirror.js
# expected: 0a023b45878ce72d4d0fd173d7e6fbee2434d6b9dbe46c859fd6be1cfe8b04aa

# 6. (Optional) Re-create the extension package from the sources
zip -r kagenote.zip manifest.json README.md src -x '*.DS_Store' 'src/icons/ico.png'
```

Steps 2 to 5 are also automated in `scripts/build-codemirror.sh --check`.
