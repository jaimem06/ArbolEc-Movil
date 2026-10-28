const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { PNG } = require('pngjs');
const root = path.resolve(__dirname, '../..');
const config = require('../../app.json').expo;
const notificationConfig = config.plugins.find(item => Array.isArray(item) && item[0] === 'expo-notifications')[1];
const asset = path.resolve(root, notificationConfig.icon);

function inspectIcon(file, size) {
  const image = PNG.sync.read(fs.readFileSync(file));
  assert.equal(image.width, size);
  assert.equal(image.height, size);
  let visible = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = (y * size + x) * 4;
    if (image.data[p + 3]) {
      visible++;
      assert.deepEqual([...image.data.subarray(p, p + 3)], [255, 255, 255], 'símbolo blanco, sin logo a color');
    }
    if (x === 0 || y === 0 || x === size - 1 || y === size - 1) assert.equal(image.data[p + 3], 0, 'margen transparente');
  }
  assert.ok(visible > size * size * 0.1 && visible < size * size * 0.7, 'el símbolo tiene contenido y no es un cuadrado opaco');
}

test('icono dedicado conserva transparencia, blanco y tamaño Android', () => {
  assert.notEqual(notificationConfig.icon, config.icon);
  assert.equal(notificationConfig.defaultChannel, 'catalog-updates');
  assert.equal(notificationConfig.color, '#1E3B4F');
  inspectIcon(asset, 96);
});

test('el plugin real de Expo genera los cinco recursos nativos sin tocar el proyecto Android', async () => {
  const { setNotificationIconAsync } = require('expo-notifications/plugin/build/withNotificationsAndroid');
  const prefix = path.join(os.tmpdir(), 'arbolec-notification-');
  const temp = fs.mkdtempSync(prefix);
  try {
    await setNotificationIconAsync(temp, asset);
    for (const [density, size] of [['mdpi', 24], ['hdpi', 36], ['xhdpi', 48], ['xxhdpi', 72], ['xxxhdpi', 96]]) {
      inspectIcon(path.join(temp, `android/app/src/main/res/drawable-${density}/notification_icon.png`), size);
    }
  } finally {
    assert.ok(path.resolve(temp).startsWith(path.resolve(prefix)), 'limpieza limitada al directorio creado para esta prueba');
    fs.rmSync(temp, { recursive: true });
  }
});
