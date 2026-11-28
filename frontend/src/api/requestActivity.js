// A shared request counter: concurrent requests cannot hide one another's loader.
let pending = 0;
const listeners = new Set();
function publish() { listeners.forEach(listener => listener()); }
export const getPendingRequests = () => pending;
export function subscribeRequests(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function beginRequest() {
  pending += 1;
  publish();
  let finished = false;
  return () => {
    if (finished) return;
    finished = true;
    pending -= 1;
    publish();
  };
}
