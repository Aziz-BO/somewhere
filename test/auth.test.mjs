import test from 'node:test';
import assert from 'node:assert/strict';
import { driverProfile, saveDriverProfile } from '../public/auth.js';
import { ageOn } from '../public/context.js';

test('saved driver details stay with their account and provide pickup-date age', () => {
  const items = new Map([['somewhere.accounts.v1', JSON.stringify({ alex: { displayName: 'Alex' }, sam: { displayName: 'Sam' } })]]);
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
  try {
    const details = {
      first_name: 'Alex', last_name: 'Demo', email: 'alex@example.com',
      phone_number: '+4915112345678', date_of_birth: '2000-12-15',
      street: 'Teststrasse 1', city: 'Munich', zip_code: '80331', country_code: 'de',
    };
    assert.equal(driverProfile('alex'), null);
    saveDriverProfile('Alex', details);
    assert.equal(driverProfile('alex').country_code, 'DE');
    assert.equal(driverProfile('sam'), null);
    assert.equal(ageOn(driverProfile('alex').date_of_birth, '2026-12-14'), 25);
    assert.equal(ageOn(driverProfile('alex').date_of_birth, '2026-12-15'), 26);
    assert.throws(() => saveDriverProfile('sam', { ...details, email: 'invalid' }), /email/);
    assert.equal(driverProfile('sam'), null);
  } finally {
    globalThis.localStorage = previous;
  }
});
