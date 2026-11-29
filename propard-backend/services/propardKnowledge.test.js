const test = require('node:test');
const assert = require('node:assert/strict');
const { getPropardCodeInfo, SCOPES } = require('./propardKnowledge');

test('only exposes predefined repository scopes', async () => {
  await assert.rejects(
    getPropardCodeInfo({ scope: '../../.env', fetchImpl: async () => { throw new Error('must not fetch'); } }),
    /non pris en charge/
  );
  assert.ok(Object.hasOwn(SCOPES, 'authentication'));
});

test('fetches code only from the fixed public Propard repository', async () => {
  const calls = [];
  const result = await getPropardCodeInfo({
    scope: 'groups',
    now: () => 1900000000000,
    fetchImpl: async url => {
      calls.push(url);
      return new Response('const groups = true;', { status: 200 });
    }
  });

  assert.equal(result.repository, 'Nolabjfjdj/Propard');
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0].path, 'propard-backend/routes/groups.js');
  assert.deepEqual(calls, [
    'https://raw.githubusercontent.com/Nolabjfjdj/Propard/main/propard-backend/routes/groups.js'
  ]);
});

test('returns recent commit metadata without exposing unrelated repository data', async () => {
  const result = await getPropardCodeInfo({
    scope: 'recent_changes',
    now: () => 1900000000001,
    fetchImpl: async url => {
      assert.equal(url, 'https://api.github.com/repos/Nolabjfjdj/Propard/commits?sha=main&per_page=8');
      return new Response(JSON.stringify([{
        sha: 'abc123',
        commit: { author: { date: '2026-11-29T00:00:00Z' }, message: 'Example update' },
        html_url: 'https://github.com/Nolabjfjdj/Propard/commit/abc123'
      }]), { status: 200 });
    }
  });

  assert.equal(result.commits.length, 1);
  assert.equal(result.commits[0].sha, 'abc123');
  assert.equal(result.commits[0].message, 'Example update');
});
