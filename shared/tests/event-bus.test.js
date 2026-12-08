import test from 'node:test';
import assert from 'node:assert/strict';

import { createEventBus } from '../event-bus.js';

test('event bus delivers published payloads to subscribers and supports unsubscribe', () => {
  const bus = createEventBus();
  const received = [];

  const unsub = bus.subscribe('calendar:published', (payload) => {
    received.push(payload);
  });

  const count1 = bus.publish('calendar:published', { count: 2 });
  assert.equal(count1, 1);
  assert.deepEqual(received, [{ count: 2 }]);

  unsub();
  const count2 = bus.publish('calendar:published', { count: 3 });
  assert.equal(count2, 0);
  assert.equal(received.length, 1);
});

test('event bus handles invalid inputs and clear cleanly', () => {
  const bus = createEventBus();
  const unsub = bus.subscribe('', null);
  unsub();
  assert.equal(bus.publish('missing', {}), 0);

  bus.subscribe('ping', () => {});
  bus.clear();
  assert.equal(bus.publish('ping', {}), 0);
});
