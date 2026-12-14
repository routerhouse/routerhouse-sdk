import test from 'node:test';
import assert from 'node:assert/strict';
import { siteFee } from '../dist/index.js';
const R = '0x1111111111111111111111111111111111111111';
// chain flags as /v1/chains answered on 2026-12-14 (fixtures/token-live-aero-base.json has the chains list)
test('site fee: open chain sends it, closed / over cap / no recipient / unknown say why, none stays silent', () => {
  assert.equal(siteFee(null, null, { name: 'Base' }).state, 'none');
  assert.equal(siteFee('50', R, { name: 'Base', integratorFees: { open: true, maxBps: 100 } }).state, 'ok');
  const closed = siteFee('50', R, { name: 'Anubis', integratorFees: { open: false, maxBps: 100 } });
  assert.equal(closed.state, 'closed'); assert.match(closed.text, /not open on Anubis/);
  const over = siteFee('150', R, { name: 'Base', integratorFees: { open: true, maxBps: 100 } });
  assert.equal(over.state, 'over'); assert.match(over.text, /up to 1%/);
  assert.equal(siteFee('50', null, { name: 'Base', integratorFees: { open: true, maxBps: 100 } }).state, 'norecipient');
  assert.equal(siteFee('50', R, { name: 'X' }).state, 'unknown');
});
