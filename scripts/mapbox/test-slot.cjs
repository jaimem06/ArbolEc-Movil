'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const cache = path.join(process.env.GRADLE_USER_HOME || path.join(os.homedir(), '.gradle'), 'caches/modules-2/files-2.1');
function cachedJar(group, artifact, version) {
  const dir = path.join(cache, group, artifact);
  if (!fs.existsSync(dir)) throw new Error(`Falta ${artifact} en la caché de Gradle. Ejecuta primero una compilación Android con Kotlin.`);
  const versions = version ? [version] : fs.readdirSync(dir).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  for (const candidate of versions) {
    const candidateDir = path.join(dir, candidate);
    if (!fs.existsSync(candidateDir)) continue;
    const jar = fs.readdirSync(candidateDir, { recursive: true }).find(file => file.endsWith('.jar') && !file.includes('-sources') && !file.includes('-javadoc'));
    if (jar) return { file: path.join(candidateDir, jar), version: candidate };
  }
  throw new Error(`No se encontró el JAR de ${artifact}.`);
}

const compiler = cachedJar('org.jetbrains.kotlin', 'kotlin-compiler-embeddable');
const stdlib = cachedJar('org.jetbrains.kotlin', 'kotlin-stdlib', compiler.version).file;
const annotations = cachedJar('org.jetbrains', 'annotations').file;
const classpath = [compiler.file, stdlib, annotations,
  cachedJar('org.jetbrains.kotlin', 'kotlin-script-runtime', compiler.version).file,
  cachedJar('org.jetbrains.kotlin', 'kotlin-reflect').file,
  cachedJar('org.jetbrains.intellij.deps', 'trove4j').file,
].join(path.delimiter);
const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java';
function run(args) {
  const result = spawnSync(java, ['-Dfile.encoding=UTF-8', ...args], { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}

const sourceRoot = path.join(root, 'node_modules/@rnmapbox/maps/android/src/main');
const files = fs.readdirSync(sourceRoot, { recursive: true }).filter(file => /\.(kt|ejs)$/.test(file));
const setters = [];
for (const file of files) {
  const source = fs.readFileSync(path.join(sourceRoot, file), 'utf8');
  const method = source.match(/override fun setSlot\(layer: [^,]+, slot: Dynamic\)\s*\{[^}]+\}/);
  if (method) setters.push({ file, method: method[0] });
}
assert.ok(setters.some(({ file }) => file.endsWith('RNMBXFillLayerManager.kt')));
assert.ok(setters.some(({ file }) => file.endsWith('LayerManagerCommonProps.codepart-kt.ejs')));

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'arbolec-mapbox-slot-'));
try {
  const write = (name, content) => { const target = path.join(work, name); fs.writeFileSync(target, content); return target; };
  const stubs = [
    write('Logging.kt', 'package com.facebook.common.logging\nobject FLog { fun e(tag: String, message: String) {} }'),
    write('Constants.kt', 'package com.facebook.react.common\nobject ReactConstants { const val TAG = "ReactNative" }'),
    write('Bridge.kt', 'package com.facebook.react.bridge\nenum class ReadableType { Null, Boolean, Number, String, Map, Array }\ninterface ReadableArray\ninterface ReadableMap'),
  ];
  const methods = setters.map(({ method }, i) => method.replace(/override fun setSlot\(layer: [^,]+,/, `fun setSlot${i}(layer: Layer,`));
  const fixture = write('SlotRegression.kt', `
import com.facebook.react.bridge.Dynamic
import com.facebook.react.bridge.DynamicFromObject
class Layer {
  var lastSlot: String? = null
  fun setSlot(value: String?) { lastSlot = value }
}
${methods.join('\n')}
fun main() {
  // Reproduce la conversión que fallaba con el Dynamic de React Native instalado.
  check(runCatching { DynamicFromObject(null).asString() }.exceptionOrNull() is ClassCastException)
  val setters = listOf(${setters.map((_, i) => '::setSlot' + i).join(', ')})
  for (setter in setters) {
    val layer = Layer()
    for (value in listOf(null, "top", null, null, "middle", "bottom", "top", null)) {
      setter(layer, DynamicFromObject(value))
      check(layer.lastSlot == value) { "Slot cambiado o no eliminado: $value" }
    }
    // Los valores inválidos siguen rechazándose; no se ocultan errores de tipo.
    for (invalid in listOf(12.0, true, object {})) {
      check(runCatching { setter(layer, DynamicFromObject(invalid)) }.exceptionOrNull() is ClassCastException)
    }
  }
  println("OK: "+setters.size+" setters Kotlin, ocho transiciones de slot por setter y rechazo de tipos inválidos.")
}
`);
  const bridgeRoot = path.join(root, 'node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/bridge');
  run(['-cp', classpath, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect',
    '-classpath', [stdlib, annotations].join(path.delimiter), '-jvm-target', '17', '-d', path.join(work, 'classes'),
    path.join(bridgeRoot, 'Dynamic.kt'), path.join(bridgeRoot, 'DynamicFromObject.kt'), ...stubs, fixture]);
  process.stdout.write(run(['-cp', [path.join(work, 'classes'), stdlib].join(path.delimiter), 'SlotRegressionKt']));
} finally {
  assert.equal(path.dirname(path.resolve(work)), path.resolve(os.tmpdir()));
  assert.ok(path.basename(work).startsWith('arbolec-mapbox-slot-'));
  assert.ok(!fs.lstatSync(work).isSymbolicLink());
  const removeContents = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const target = path.join(dir, entry.name);
      if (entry.isDirectory()) removeContents(target);
      else fs.unlinkSync(target);
    }
    fs.rmdirSync(dir);
  };
  removeContents(work);
}
