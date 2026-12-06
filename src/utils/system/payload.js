export function stripInternalFields(response) {
  if (!response || typeof response !== 'object') {
    return { payload: response, autoDeleteMs: 0 };
  }

  const { autoDeleteMs = 0, ...payload } = response;
  const nonce = payload.nonce;
  const validNonce = typeof nonce === 'string'
    || (typeof nonce === 'number' && Number.isInteger(nonce));
  if (nonce !== undefined && !validNonce) delete payload.nonce;

  return { payload, autoDeleteMs };
}
