/**
 * Lightweight Pub/Sub Event Bus for decoupled module communication.
 * Modules communicate only via shared storage and this event bus.
 */

export function createEventBus() {
  const listeners = new Map();

  function subscribe(eventName, handler) {
    if (!eventName || typeof handler !== 'function') {
      return () => {};
    }
    if (!listeners.has(eventName)) {
      listeners.set(eventName, new Set());
    }
    const set = listeners.get(eventName);
    set.add(handler);
    return () => {
      set.delete(handler);
      if (set.size === 0) listeners.delete(eventName);
    };
  }

  function publish(eventName, payload) {
    const set = listeners.get(eventName);
    if (!set) return 0;
    let delivered = 0;
    for (const handler of Array.from(set)) {
      handler(payload);
      delivered += 1;
    }
    return delivered;
  }

  function clear() {
    listeners.clear();
  }

  return { subscribe, publish, clear };
}

export const appEventBus = createEventBus();
