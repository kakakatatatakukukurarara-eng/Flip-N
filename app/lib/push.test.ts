import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedPushEndpoint, isValidTimeZone } from './push.ts';

test('push endpoints are limited to HTTPS browser push providers', () => {
  assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/token'), true);
  assert.equal(isAllowedPushEndpoint('https://web.push.apple.com/token'), true);
  assert.equal(isAllowedPushEndpoint('http://fcm.googleapis.com/fcm/send/token'), false);
  assert.equal(isAllowedPushEndpoint('https://127.0.0.1/'), false);
  assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com.attacker.test/token'), false);
});

test('time zones must be recognized IANA time zones', () => {
  assert.equal(isValidTimeZone('Asia/Tokyo'), true);
  assert.equal(isValidTimeZone('not-a-time-zone'), false);
});
