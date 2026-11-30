import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoom, privateIPv4, readRoom } from '../src/engine/room.js';

const KEY = 'ab'.repeat(32);

test('accepts the QR fragment with private IPv4 hosts, port and key', () => {
  const room = parseRoom('hosts=192.168.1.20,10.0.0.4&port=40103&key=' + KEY);
  assert.deepEqual({ ...room }, { hosts: ['192.168.1.20', '10.0.0.4'], port: 40103, key: KEY, valid: true });
  assert.equal(parseRoom('hosts=172.16.0.1&key=' + KEY).port, 40103, 'default port');
  assert.equal(parseRoom('hosts=' + Array.from({ length: 12 }, (_, i) => '10.0.0.' + i).join(',') + '&key=' + KEY).hosts.length, 8);
});

test('rejects public or malformed hosts, bad ports and bad keys', () => {
  for (const fragment of [
    'hosts=8.8.8.8&key=' + KEY, 'hosts=192.168.1.256&key=' + KEY, 'hosts=192.168.01.2&key=' + KEY, 'hosts=example.com&key=' + KEY,
    'hosts=10.0.0.1&port=80&key=' + KEY, 'hosts=10.0.0.1&port=70000&key=' + KEY, 'hosts=10.0.0.1&key=' + KEY.toUpperCase(),
    'hosts=10.0.0.1&key=abc', '', 'room=1',
  ]) assert.equal(parseRoom(fragment).valid, false, fragment);
  for (const host of ['10.1.2.3', '127.0.0.1', '172.31.255.255', '192.168.0.1', '169.254.1.1']) assert.ok(privateIPv4(host), host);
  for (const host of ['172.32.0.1', '172.15.0.1', '11.0.0.1', '1.2.3']) assert.ok(!privateIPv4(host), host);
});

test('removes the fragment from the address bar and survives a reload through history.state', () => {
  const calls = [];
  const history = { state: null, replaceState(state, _title, url) { calls.push(url); this.state = state; } };
  const room = readRoom({ hash: '#hosts=10.0.0.2&port=40103&key=' + KEY, pathname: '/FREEMIC/' }, history);
  assert.equal(room.valid, true);
  assert.deepEqual(calls, ['/FREEMIC/']);
  assert.deepEqual(history.state, { hosts: '10.0.0.2', port: 40103, key: KEY });
  const reloaded = readRoom({ hash: '', pathname: '/FREEMIC/' }, history);
  assert.deepEqual({ ...reloaded }, { hosts: ['10.0.0.2'], port: 40103, key: KEY, valid: true });
  const none = { state: null, replaceState() { throw new Error('must not rewrite without a room'); } };
  assert.equal(readRoom({ hash: '#hosts=8.8.8.8&key=' + KEY, pathname: '/' }, none).valid, false);
});
