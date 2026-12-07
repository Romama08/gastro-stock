import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecast, plan } from './algorithms.js';
test('weighted forecast', () => assert.equal(forecast([10, 20, 30]), 140 / 6));
test('expiry and deficit', () => {
    const r = plan([{ id: 1, quantity: 10, cost: 5, expiry: '2026-01-01' }], 3, ['2026-01-01', '2026-01-02']);
    assert.equal(r.waste, 7);
    assert.equal(r.purchase, 3);
    assert.equal(r.loss, 35);
});
test('FEFO across batches', () => {
    const r = plan([{ id: 1, quantity: 10, cost: 2, expiry: '2026-01-03' }, { id: 2, quantity: 5, cost: 3, expiry: '2026-01-01' }], 6, ['2026-01-01']);
    assert.equal(r.waste, 0);
    assert.equal(r.purchase, 0);
});
test('reserve and expired stock', () => {
    const r = plan([{ id: 1, quantity: 4, cost: 0.045, expiry: '2025-12-31' }], 2, ['2026-01-01'], 3);
    assert.equal(r.purchase, 5);
    assert.equal(r.waste, 4);
    assert.equal(r.loss, 0.18);
});
