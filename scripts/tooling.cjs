// SDK 54 still targets tar 7's writable extractor and image-size 1's path API.
// Keep these adapters narrow and fail on upstream changes instead of silently
// falling back to the affected versions. Only build tooling is changed.
const fs = require('node:fs')
const path = require('node:path')
function adapt(file, before, after) {
  const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  if (source.includes(after)) return
  if (!source.includes(before)) throw Error('Review build adapter for ' + file)
  fs.writeFileSync(file, source.replace(before, after))
}
const root = (name, base = __dirname) =>
  path.dirname(require.resolve(name + '/package.json', { paths: [base] }))
const cli = root('@expo/cli', root('expo'))
const tar = path.join(cli, 'build/src/utils/npm.js')
adapt(
  tar,
  `    const transformStream = new (_stream()).PassThrough();
    transformStream.on('data', (chunk)=>{
        hash.update(chunk);
    });
    await pipeline(stream, transformStream, (0, _tar().extract)({
        cwd,
        filter,
        onentry: (0, _createFileTransform.createEntryResolver)(name),`,
  `    async function* checkedInput() {
        for await (const chunk of stream) { hash.update(chunk); yield chunk }
    }
    await (0, _tar().extract)({
        input: checkedInput(),
        cwd,
        filter,
        onEntry: (0, _createFileTransform.createEntryResolver)(name),`,
)
adapt(tar, '    }, fileList));', '    }, fileList);')
adapt(
  path.join(root('metro'), 'src/Assets.js'),
  '(0, _imageSize.default)(isImageInput)',
  "(0, _imageSize.default)(typeof isImageInput === 'string' ? _fs.default.readFileSync(isImageInput) : isImageInput)",
)
// The dev browser launcher uses callback-based rimraf. Glob now returns a promise.
adapt(
  path.join(root('rimraf'), 'rimraf.js'),
  '    glob(p, options.glob, afterGlob)',
  '    glob.glob(p, options.glob).then(files => afterGlob(null, files), afterGlob)',
)
