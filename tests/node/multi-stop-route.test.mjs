import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const Router = createRequire(import.meta.url)('../../router.js');
const nodes = [[103.80, 1.30], [103.81, 1.30], [103.81, 1.32], [103.82, 1.32], [103.90, 1.40]];
const graph = { nodes, edges: [[0, 1, 0, 1, []], [1, 2, 4, 0, []], [2, 3, 2, 0, []]] };

test('multi-stop route joins geometry, totals, path colours and stop directions in order', () => {
  Router.load(graph);
  const result = Router.routeThrough(nodes.slice(0, 4));
  const parts = [Router.route(nodes[0], nodes[1]), Router.route(nodes[1], nodes[2]), Router.route(nodes[2], nodes[3])];
  assert.deepEqual(result.coords, nodes.slice(0, 4));
  assert.deepEqual(result.stops.map(s => s.coordIndex), [1, 2]);
  assert.deepEqual(result.stops.map(s => s.coord), [nodes[1], nodes[2]]);
  assert.deepEqual(result.legs.map(l => l.kind), ['cycling', 'road', 'foot']);
  for (const key of ['meters', 'cyclingMeters', 'pcnMeters', 'roadMeters', 'footMeters', 'quietRoadMeters', 'busyRoadMeters']) {
    assert.equal(result[key], parts.reduce((total, part) => total + part[key], 0));
  }
  assert.equal(result.cyclingPct, result.cyclingMeters / result.meters);
  assert.equal(result.hasCarWay, true);
  assert.deepEqual(result.directions.filter(d => d.type === 'arrive').map(d => d.text), ['Arrive at stop 1', 'Arrive at stop 2', 'Arrive at destination']);
});

test('every alternative visits each stop, even on a round trip', () => {
  Router.load(graph);
  const options = Router.routeThree(nodes[0], nodes[0], [nodes[2], nodes[3]]);
  assert.ok(options.length > 0);
  for (const { route } of options) {
    assert.deepEqual(route.stops.map(s => route.coords[s.coordIndex]), [nodes[2], nodes[3]]);
    assert.deepEqual(route.coords[0], nodes[0]);
    assert.deepEqual(route.coords.at(-1), nodes[0]);
    assert.ok(route.meters > 0);
  }
});

test('unreachable or out-of-coverage stops fail the entire route', () => {
  Router.load(graph);
  assert.equal(Router.routeThree(nodes[0], nodes[3], [nodes[4]]), null);
  assert.equal(Router.routeThree(nodes[0], nodes[3], [[104.60, 1.20]]), null);
  assert.equal(Router.routeThrough([nodes[0]]), null);
});

test('repeated stops and zero-length parts keep geometry connected', () => {
  Router.load(graph);
  const result = Router.routeThrough([nodes[0], nodes[0], nodes[1], nodes[1], nodes[3]]);
  assert.deepEqual(result.coords, nodes.slice(0, 4));
  assert.deepEqual(result.stops.map(s => s.coordIndex), [0, 1, 1]);
  assert.equal(result.meters, Router.route(nodes[0], nodes[3]).meters);
  assert.equal(result.directions.at(-1).text, 'Arrive at destination');
});
