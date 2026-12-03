'use strict';

const crypto = require('node:crypto');
const forge = require('node-forge');

function keys(publicExponent = 65537) {
  const pair = crypto.generateKeyPairSync('rsa', {
    modulusLength: 1024, publicExponent,
    privateKeyEncoding: { format: 'pem', type: 'pkcs1' },
    publicKeyEncoding: { format: 'pem', type: 'pkcs1' },
  });
  return {
    privateKey: forge.pki.privateKeyFromPem(pair.privateKey),
    publicKey: forge.pki.publicKeyFromPem(pair.publicKey),
  };
}

function digestInfo(hash, { parameters = true, garbage = false, outerGarbage = false,
  oid = forge.oids.sha256 } = {}) {
  const a = forge.asn1;
  const node = (type, constructed, value) => a.create(a.Class.UNIVERSAL, type, constructed, value);
  const children = [node(a.Type.OID, false, a.oidToDer(oid).getBytes())];
  if (parameters) children.push(node(a.Type.NULL, false, ''));
  if (garbage) children.push(node(a.Type.OCTETSTRING, false, 'unconsumed bytes'));
  const outer = [node(a.Type.SEQUENCE, true, children), node(a.Type.OCTETSTRING, false, hash)];
  if (outerGarbage) outer.push(node(a.Type.OCTETSTRING, false, 'extra'));
  return a.toDer(node(a.Type.SEQUENCE, true, outer)).getBytes();
}

function hash(message = 'ArbolEC regression fixture') {
  return forge.md.sha256.create().update(message).digest().getBytes();
}

module.exports = { keys, digestInfo, hash };
