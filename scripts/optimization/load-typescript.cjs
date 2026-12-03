'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Ejecuta el código real con adaptadores nativos simulados, sin abrir la BD del usuario.
function loadTypescript(relativePath, mocks, expose = []) {
  const filename = path.resolve(__dirname, '../..', relativePath);
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
    },
  });
  const module = { exports: {} };
  const requireMock = (name) => {
    if (!Object.hasOwn(mocks, name)) throw new Error(`Dependencia sin simular: ${name}`);
    return mocks[name];
  };
  const exposeSource = expose.length ? `\nmodule.exports.__test = { ${expose.join(', ')} };` : '';
  vm.compileFunction(outputText + exposeSource,
    ['require', 'module', 'exports', '__filename', '__dirname', 'console'], { filename })(
    requireMock, module, module.exports, filename, path.dirname(filename),
    { log() {}, warn() {}, error() {} },
  );
  return module.exports;
}

module.exports = { loadTypescript };
