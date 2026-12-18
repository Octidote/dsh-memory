import assert from 'node:assert/strict';
import { closeStore, loadApply, makeCtx, makeTempHome, removeHome } from './helper.mjs';

const home = await makeTempHome('dsh-memory-host-');
process.env.DSH_HOME = home;
const ctx = makeCtx();
const routes = new Map();
ctx.webServer.register = (route) => {
  routes.set(route.path, route);
  return () => routes.delete(route.path);
};
const api = '/dsh-memory/api';
const assets = ['/dsh-memory/view', '/dsh-memory/view.css', '/dsh-memory/view.js'];

async function request(path, peer, payload = {}) {
  const isApi = path.startsWith(api + '/');
  const route = routes.get(isApi ? api : path);
  const req = {
    method: isApi ? 'POST' : 'GET', url: path,
    headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(payload)); },
  };
  let status;
  let text = '';
  await route.handler(req, {
    writeHead(code) { status = code; },
    end(body) { text += body ?? ''; },
  }, peer);
  return { status, body: isApi ? JSON.parse(text) : text };
}

try {
  // DSH 0.3: WebServer has already admitted a Peer. Connection must not
  // be asked to authenticate a second time; requestRejection no longer exists.
  ctx.connection = { admit() { assert.fail('unexpected second admission'); } };
  const apply = await loadApply();
  apply(ctx);
  const controller = new AbortController();
  const owner = { principal: { kind: 'owner' }, signal: controller.signal };
  const guest = { principal: { kind: 'guest' }, signal: new AbortController().signal };
  for (const path of [api, ...assets]) assert.equal(routes.get(path).auth, 'required', path);
  for (const path of assets) assert.equal((await request(path, owner)).status, 200);
  const saved = await request(api + '/add', owner, { text: 'Host compatibility fixture: Polaris Ledger' });
  assert.equal(saved.status, 200);
  assert.equal((await request(api + '/list', owner)).body.value.items[0].id, saved.body.value.memory.id);
  assert.equal((await request(api + '/graph', owner)).body.value.nodes.length, 1);
  assert.equal((await request(api + '/config', owner)).status, 200);

  controller.abort();
  for (const peer of [undefined, null, {}, { principal: owner.principal }, owner, guest]) {
    for (const path of [api + '/list', api + '/add', ...assets]) {
      const result = await request(path, peer, { text: 'Not to be recorded' });
      assert.equal(result.status, 403, path);
      if (path.startsWith(api)) assert.equal(result.body.error.code, 'forbidden');
    }
  }

  // Earlier hosts call handler(req, res) and delegate the check to the plugin.
  for (const rejection of [undefined, 401, 403]) {
    const seen = [];
    ctx.connection = { requestRejection(req) { seen.push(req.url); return rejection; } };
    const paths = [api + '/list', ...assets];
    for (const path of paths) {
      const result = await request(path);
      assert.equal(result.status, rejection === undefined ? 200 : 403, path);
      if (path.startsWith(api) && result.status === 200) assert.equal(result.body.value.items.length, 1);
    }
    assert.deepEqual(seen, paths);
  }
  console.log(JSON.stringify({ ok: true, host: 'owner peer + legacy connection', routes: routes.size }));
} finally {
  await closeStore(ctx);
  await removeHome(home);
}
