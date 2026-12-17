// Live check of accounts and sync against your Firebase project: it creates a throwaway account
// (never yours), signs two simulated devices in to it, makes offline changes on each, syncs, and
// they must end up identical. The account is deleted at the end.
// Usage: node scripts/sync-check.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const E = require('../js/engine.js');
const Core = require('../js/sync-core.js');
const { createSyncEngine } = require('../js/sync.js');
const { createFirestoreTransport } = require('../js/firestore.js');
const { createAuth } = require('../js/auth.js');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'sync-config.js'), 'utf8'), sandbox);
const real = sandbox.window.MotionSyncConfig;
if (!real || !real.apiKey) {
  console.error('js/sync-config.js has no Firebase config yet.');
  process.exit(1); // nothing is in flight yet, so exiting immediately is safe
}
const config = { apiKey: real.apiKey, projectId: real.projectId };
const email = `sync-check-${crypto.randomBytes(6).toString('hex')}@example.com`;
const password = crypto.randomBytes(18).toString('hex');

async function device(initial, fresh, create) {
  const data = E.recomputeDerived(Object.assign({ baseline_pp: 0, baseline_best_streak: 0, categories: [], active_tasks: [], history: [] }, initial));
  Core.ensureSyncState(data);
  if (fresh) data.sync.fresh = true;
  else Core.adoptExisting(data);
  const kv = new Map();
  const auth = createAuth(config, { get: async k => kv.get(k) || null, set: async (k, v) => kv.set(k, v), remove: async k => kv.delete(k) });
  const who = await auth.signIn(email, password, { create });
  Core.joinAccount(data, who.uid, { created: create });
  const transport = createFirestoreTransport(config, auth);
  const engine = createSyncEngine({ transport, store: { get: () => data, commitRemote: fn => fn(data) } });
  return {
    data,
    auth,
    sync: () => engine.sync(),
    change(fn) {
      const before = Core.recordMap(data);
      fn(data);
      Core.trackChanges(data, before);
      E.recomputeDerived(data);
    }
  };
}

// Deletes the throwaway account. Its few records stay in Firestore, readable by no one.
async function deleteAccount(auth) {
  const idToken = await auth.token();
  await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${config.apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken })
  });
}

async function check(laptop) {
  const phone = await device({}, true, false);
  console.log(`Using throwaway account ${email}`);
  await laptop.sync();
  await phone.sync();
  console.log(`Phone received ${phone.data.active_tasks.length} tasks`);

  phone.change(d => E.completeTask(d, 'b'));
  laptop.change(d => { d.active_tasks.find(t => t.id === 'a').title = 'Task A (edited on laptop)'; });
  await phone.sync();
  await laptop.sync();
  await phone.sync();

  const view = d => JSON.stringify({ tasks: d.active_tasks.map(t => [t.id, t.title]).sort(), history: d.history.map(h => h.id).sort(), pp: d.total_pp });
  if (view(laptop.data) !== view(phone.data)) {
    console.error('Devices did not converge:\n', view(laptop.data), '\n', view(phone.data));
    process.exitCode = 1;
    return;
  }
  console.log(`Both devices agree: ${view(laptop.data)}`);
  console.log('Sync works.');
}

(async () => {
  const due = new Date(Date.now() + 5 * 3600 * 1000);
  const laptop = await device({
    categories: [{ id: 'cat-work', name: 'Work', icon: 'briefcase', color: '#60A5FA', weight: 1, active: true }],
    active_tasks: [
      { id: 'a', title: 'Task A', category: 'Work', severity: 'med', base_pp: 100, deadline: due.toISOString(), recurring: 'none' },
      { id: 'b', title: 'Task B', category: 'Work', severity: 'high', base_pp: 100, deadline: due.toISOString(), recurring: 'daily' }
    ]
  }, false, true);
  try {
    await check(laptop);
  } finally {
    await deleteAccount(laptop.auth).catch(err => console.warn('Could not delete the throwaway account:', err.message || err));
  }
})().catch(err => {
  console.error('Sync check failed:', err.message || err);
  process.exitCode = 1;
});
