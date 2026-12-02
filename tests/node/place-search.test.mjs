import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = fs.readFileSync(new URL('../../place-search.js', import.meta.url), 'utf8');
const feature = (properties = {}, coordinates = [103.86, 1.28]) => ({
  type: 'Feature', geometry: { type: 'Point', coordinates },
  properties: { name: 'A cafe', street: 'Bayfront Avenue', housenumber: '10', postcode: '018956', countrycode: 'SG', osm_type: 'N', osm_id: 123, ...properties }
});

function client(fetcher) {
  let time = 0, timerId = 0;
  const timers = new Map(), requests = [];
  const context = vm.createContext({
    AbortController, DOMException, URLSearchParams,
    performance: { now: () => time },
    setTimeout: (fn, ms) => { timers.set(++timerId, { fn, at: time + ms }); return timerId; },
    clearTimeout: id => timers.delete(id),
    fetch: async (url, options) => {
      requests.push({ url, options, at: time });
      return fetcher ? fetcher(url, options) : { ok: true, status: 200, json: async () => ({ features: [feature()] }) };
    }
  });
  vm.runInContext(source, context);
  return {
    ...context.PlaceSearch, requests,
    advance(ms) {
      const target = time + ms;
      while (true) {
        const next = [...timers].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        time = next[1].at; timers.delete(next[0]); next[1].fn();
      }
      time = target;
    }
  };
}
const signal = () => new AbortController().signal;

test('online results validate Singapore points and stable IDs, and deduplicate results', () => {
  const api = client();
  const hits = api.normalise({ features: [
    feature(), feature(), feature({ countrycode: 'MY' }), feature({}, [101.1, 3.1]),
    feature({}, [null, 1.3]), feature({ osm_id: -1 }), feature({ name: '', osm_id: 456 }), null, false, {}
  ] }, 'cafe');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].address, '10 Bayfront Avenue 018956');
  assert.equal(hits[0].rk, 'photon');
  assert.equal(hits[0].rv.id, 123);
  assert.equal(hits[1].name, '10 Bayfront Avenue');
});

test('search requests restrict the country and omit location, credentials and persistent caching', async () => {
  const api = client();
  await api.search('A cafe', signal());
  const { url, options } = api.requests[0], params = new URL(url).searchParams;
  assert.equal(params.get('countrycode'), 'SG');
  assert.equal(params.get('q'), 'A cafe');
  assert.equal(params.has('lat'), false);
  assert.equal(params.has('lon'), false);
  assert.equal(options.cache, 'no-store');
  assert.equal(options.credentials, 'omit');
});

test('cached queries expire after five minutes and the memory cache holds at most 50 entries', async () => {
  const api = client();
  await api.search('cafe', signal());
  await api.search('CAFE', signal());
  assert.equal(api.requests.length, 1);
  api.advance(300001);
  await api.search('cafe', signal());
  assert.equal(api.requests.length, 2);
  for (let i = 0; i < 50; i++) { api.advance(1000); await api.search('place ' + i, signal()); }
  api.advance(1000);
  await api.search('cafe', signal());
  assert.equal(api.requests.length, 53);
});

test('requests are spaced by one second and cancellation removes queued requests', async () => {
  const api = client();
  await api.search('first', signal());
  const controller = new AbortController();
  const cancelled = api.search('cancel me', controller.signal);
  const rejected = assert.rejects(cancelled, { name: 'AbortError' });
  controller.abort(); await rejected;
  const second = api.search('second', signal());
  api.advance(999);
  assert.equal(api.requests.length, 1);
  api.advance(1); await second;
  assert.equal(api.requests[1].at, 1000);
});

test('rate limiting pauses requests for a minute', async () => {
  const api = client(async () => ({ status: 429, ok: false }));
  await assert.rejects(api.search('first', signal()), /Search is busy/);
  await assert.rejects(api.search('second', signal()), /Search is busy/);
  assert.equal(api.requests.length, 1);
  api.advance(60000);
  await assert.rejects(api.search('third', signal()), /Search is busy/);
  assert.equal(api.requests.length, 2);
});

test('slow searches abort at eight seconds and malformed responses fail clearly', async () => {
  const api = client((_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')));
  }));
  const pending = api.search('slow', signal());
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  api.advance(8000); await rejected;
  const malformed = client(async () => ({ ok: true, status: 200, json: async () => ({ error: 'bad response' }) }));
  await assert.rejects(malformed.search('bad', signal()), /Invalid search response/);
});

test('service worker leaves search queries to the browser without reading or writing caches', () => {
  const worker = fs.readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  const handlers = new Map();
  const context = vm.createContext({
    URL,
    self: { location: { pathname: '/sw.js', origin: 'https://example.com' }, addEventListener: (name, fn) => handlers.set(name, fn) },
    caches: { open() { assert.fail('Search queries must not enter CacheStorage'); } }
  });
  vm.runInContext(worker, context);
  let intercepted = false;
  handlers.get('fetch')({
    request: { method: 'GET', url: 'https://photon.komoot.io/api/?q=private-address' },
    respondWith() { intercepted = true; }
  });
  assert.equal(intercepted, false);
});
