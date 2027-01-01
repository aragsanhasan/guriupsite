import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentRequest, submitPayment } from '../src/app/lib/waafi.ts';

const wallet = paymentRequest('agent', 'wallet', '+252 63 1234567');

test('monthly plans use the server prices and method-specific phone fields', () => {
  assert.deepEqual(wallet, {
    planId: 'agent_premium', method: 'wallet', cents: 1000, phone: '252631234567',
  });
  assert.deepEqual(paymentRequest('hotel', 'bank', '+253 77 123456'), {
    planId: 'hotel_premium', method: 'bank', cents: 2000, bankPhone: '25377123456',
  });
  for (const value of ['', '+252', '+252 00 1234567', '252abc631234567', '+254631234567']) {
    assert.equal(paymentRequest('agent', 'wallet', value), null);
  }
});

test('preserves confirmed, active, invalid and declined outcomes', async () => {
  for (const status of ['paid', 'active', 'invalid', 'declined']) {
    const data = { status, referenceId: 'example' };
    assert.deepEqual(await submitPayment(wallet, async () => ({ data })), data);
  }
});

test('unknown responses and network failures never retry or report success', async () => {
  for (const data of [undefined, {status:'review'}, {status:'unexpected'}]) {
    const result = await submitPayment(wallet, async () => ({ data }));
    assert.equal(result.status, 'review');
  }
  let attempts = 0;
  const result = await submitPayment(wallet, async () => {
    attempts++;
    throw new Error('timeout');
  });
  assert.equal(attempts, 1);
  assert.equal(result.status, 'review');
});

test('handles missing authentication or incomplete service configuration', async () => {
  for (const [code, status] of [['unauthenticated','auth'], ['failed-precondition','unavailable'], ['not-found','unavailable']]) {
    const result = await submitPayment(wallet, async () => { throw {code: 'functions/' + code}; });
    assert.equal(result.status, status);
  }
});
