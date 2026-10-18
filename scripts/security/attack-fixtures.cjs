'use strict';

// Synthetic inputs only. Run in a child process with a timeout: unpatched
// parsers may never return. No network, real certificates or user data.
const braces = require('braces');

function nestedAst(depth) {
  let ast = { type: 'text', value: 'x' };
  for (let i = 0; i < depth; i++) ast = { type: 'root', nodes: [ast] };
  return ast;
}

const attacks = {
  'braces.compile': () => braces.compile('{'.repeat(4000) + 'a,b' + '}'.repeat(4000)),
  'braces.expand': () => braces.expand('{'.repeat(4000) + 'x' + '}'.repeat(4000)),
  'braces.stringify': () => braces.stringify('{'.repeat(4000) + 'x' + '}'.repeat(4000)),
  'braces.parens': () => braces.compile('('.repeat(4000) + 'x' + ')'.repeat(4000)),
  'braces.ast.compile': () => braces.compile(nestedAst(10000)),
  'braces.ast.expand': () => braces.expand(nestedAst(10000)),
  'braces.ast.stringify': () => braces.stringify(nestedAst(10000)),
};

module.exports = { attacks, nestedAst };

if (require.main === module) {
  try {
    const value = attacks[process.argv[2]]();
    console.log(JSON.stringify({ outcome: 'returned', value }));
  } catch (error) {
    console.log(JSON.stringify({ outcome: 'rejected', name: error.name, message: error.message }));
  }
}
