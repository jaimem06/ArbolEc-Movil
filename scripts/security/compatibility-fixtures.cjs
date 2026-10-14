'use strict';
const patterns = [
  '', 'plain', '{}', '{a,b}', 'src/{components,modules}/**/*.{ts,tsx}',
  '{1..5}', '{01..05}', '{5..1}', '{a..e}', '{a,{b,c}}',
  '{a,b}{1,2}', 'a/{b,c}/d', '${name}', '\\{literal\\}', '{a\\,b,c}',
  '[{a,b}]', '"{a,b}"', "'{a,b}'", '({a,b})', '(a|(b|c))',
  '{unclosed', '(unclosed', '{a,,b}', '{a,a}', '{a,b}/{1..3..2}',
];
const options = [{}, { expand: true }, { expand: true, nodupes: true, noempty: true },
  { escapeInvalid: true }, { keepEscaping: true, keepQuotes: true }];
function snapshot() {
  const braces = require('braces');
  return patterns.flatMap(pattern => options.map(option => ({
    pattern, option, output: braces(pattern, option),
  })));
}
module.exports = { snapshot };
if (require.main === module) console.log(JSON.stringify(snapshot(), null, 2));
