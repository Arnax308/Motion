/* ==========================================================================
   MOTION FIRESTORE TRANSPORT — Firebase REST calls, no SDK.
   push(records) writes the signed-in account's records with a server
   timestamp; pull(cursor) reads everything written after the cursor, in
   server-time order.
   ========================================================================== */

(function (root) {
  const PAGE = 500;

  // auth: from Motion.Auth.createAuth. Each account's records live under users/<uid>, which
  // the Firestore rules let only that account read or write.
  function createFirestoreTransport(config, auth, fetchImpl) {
    const doFetch = fetchImpl || ((...args) => fetch(...args));
    const docsRoot = `projects/${config.projectId}/databases/(default)/documents`;
    const apiBase = `https://firestore.googleapis.com/v1/${docsRoot}`;

    async function request(url, body) {
      const idToken = await auth.token();
      const res = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify(body)
      });
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) { /* non-JSON error page */ }
      if (!res.ok) {
        // runQuery wraps its error in an array; other endpoints return it directly
        const detail = (Array.isArray(json) ? json[0] : json) || {};
        const err = new Error((detail.error && (detail.error.message || detail.error.status)) || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return json;
    }

    // The signed-in account's folder, read on every call so a sign-out mid-sync can't write
    // one account's records into another's
    async function spacePath() {
      const who = await auth.current();
      if (!who) throw ((root.Motion && root.Motion.Auth) || require('./auth.js')).signedOutError();
      return `users/${who.uid}`;
    }

    function docId(key) {
      return key.replace(/\//g, '_');
    }

    async function push(records) {
      if (!records.length) return;
      const space = await spacePath();
      const writes = records.map(r => ({
        update: {
          name: `${docsRoot}/${space}/records/${docId(r.key)}`,
          fields: {
            key: { stringValue: r.key },
            json: { stringValue: r.json || '' },
            updated_at: { integerValue: String(r.updated_at) },
            deleted: { booleanValue: !!r.deleted },
            device: { stringValue: r.device || '' }
          }
        },
        updateTransforms: [{ fieldPath: 'synced_at', setToServerValue: 'REQUEST_TIME' }]
      }));
      await request(`${apiBase}:commit`, { writes });
    }

    // cursor: { t: server timestamp, name: document name } of the last record seen, or null
    async function pull(cursor) {
      const space = await spacePath();
      const structuredQuery = {
        from: [{ collectionId: 'records' }],
        orderBy: [
          { field: { fieldPath: 'synced_at' }, direction: 'ASCENDING' },
          { field: { fieldPath: '__name__' }, direction: 'ASCENDING' }
        ],
        limit: PAGE
      };
      if (cursor) {
        structuredQuery.startAt = {
          values: [{ timestampValue: cursor.t }, { referenceValue: cursor.name }],
          before: false
        };
      }
      const rows = await request(`${apiBase}/${space}:runQuery`, { structuredQuery });
      const docs = (rows || []).filter(r => r.document).map(r => r.document);
      const records = docs.map(d => ({
        key: d.fields.key.stringValue,
        json: d.fields.json ? d.fields.json.stringValue : '',
        updated_at: Number(d.fields.updated_at.integerValue),
        deleted: !!(d.fields.deleted && d.fields.deleted.booleanValue)
      }));
      const last = docs[docs.length - 1];
      return {
        records,
        cursor: last ? { t: last.fields.synced_at.timestampValue, name: last.name } : cursor,
        more: docs.length === PAGE
      };
    }

    return { push, pull };
  }

  root.Motion = root.Motion || {};
  root.Motion.createFirestoreTransport = createFirestoreTransport;
  if (typeof module !== 'undefined' && module.exports) module.exports = { createFirestoreTransport };
})(typeof window !== 'undefined' ? window : globalThis);
