import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stripInternalFields } from '../src/utils/system/payload.js';

test('removes internal auto-delete metadata and malformed message nonces', () => {
  const response = {
    content: 'Result',
    autoDeleteMs: 2500,
    nonce: null,
  };

  assert.deepEqual(stripInternalFields(response), {
    payload: { content: 'Result' },
    autoDeleteMs: 2500,
  });
  assert.equal(response.nonce, null);
});

test('preserves valid string and integer nonces', () => {
  assert.equal(stripInternalFields({ nonce: 'request-1' }).payload.nonce, 'request-1');
  assert.equal(stripInternalFields({ nonce: 42 }).payload.nonce, 42);
  assert.equal('nonce' in stripInternalFields({ nonce: 4.2 }).payload, false);
});
