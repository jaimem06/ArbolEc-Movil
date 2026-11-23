'use strict';
/**
 * Reglas de hooks en la pantalla de registro: las compuertas (permiso de registrar, preparación del
 * tenant) devuelven otra vista antes del formulario. Ningún hook puede quedar después de esos
 * `return`: cuando la condición cambia entre renders, React lanza "Rendered fewer/more hooks than
 * expected" y la pantalla se cierra en vez de mostrar la compuerta o el formulario.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SOURCE = path.resolve(__dirname, '../../src/modules/drawer/presentation/screens/RegisterTree/RegisterTreeScreen.tsx');

const wrapperBody = () => {
  const source = fs.readFileSync(SOURCE, 'utf8');
  const start = source.indexOf('export default function RegisterTreeScreen(');
  assert.ok(start >= 0, 'RegisterTreeScreen debe ser la exportación por defecto');
  return source.slice(start);
};

test('la pantalla de registro no llama hooks después de un return condicional', () => {
  const body = wrapperBody();
  const firstConditionalReturn = body.search(/\n\s*if \([^)]*\) \{\n\s*return \(/);
  assert.ok(firstConditionalReturn > 0, 'debe existir al menos una compuerta con return');
  const afterReturn = body.slice(firstConditionalReturn);
  const hookCalls = afterReturn.match(/\buse[A-Z]\w*\(/g) ?? [];
  assert.deepEqual(hookCalls, [], `hooks después del primer return condicional: ${hookCalls.join(', ')}`);
});

test('la compuerta de permiso y la de preparación siguen existiendo y van después de todos los hooks', () => {
  const body = wrapperBody();
  const lastHook = Math.max(...[...body.matchAll(/\buse[A-Z]\w*\(/g)].map(m => m.index));
  assert.ok(body.indexOf('if (registrationBlocked)') > lastHook);
  assert.ok(body.indexOf('if (gated)') > lastHook);
  assert.ok(body.includes('<RegistrationBlockedGate') && body.includes('<TenantPreparationGate'));
});
