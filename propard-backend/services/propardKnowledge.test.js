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

test('returns short code excerpts matching the user question', async () => {
  const lines = Array.from({ length: 80 }, (_, index) => `const unrelatedLine${index} = 'unused';`);
  lines[40] = 'function encryptGroupMessage() {';
  lines[41] = '  return encryptWithAesGcm(groupKey, message);';
  lines[42] = '}';
  const source = lines.join('\n');
  const result = await getPropardCodeInfo({
    scope: 'groups',
    query: 'How does encryptGroupMessage work?',
    now: () => 1900000000002,
    fetchImpl: async () => new Response(source, { status: 200 })
  });

  assert.equal(result.files[0].excerpted, true);
  assert.match(result.files[0].content, /encryptGroupMessage/);
  assert.match(result.files[0].content, /encryptWithAesGcm/);
  assert.doesNotMatch(result.files[0].content, /unrelatedLine0/);
  assert.ok(result.files[0].content.length < source.length);
});
test('uses a separate cache entry for different code questions', async () => {
  let calls = 0;
  const source = 'function encryptMessage() {}\nfunction decryptMessage() {}';
  const fetchImpl = async () => {
    calls += 1;
    return new Response(source, { status: 200 });
  };
  const now = () => 1900000000003;

  await getPropardCodeInfo({ scope: 'groups', query: 'encryptMessage', now, fetchImpl });
  await getPropardCodeInfo({ scope: 'groups', query: 'decryptMessage', now, fetchImpl });

  assert.equal(calls, 2);
});

test('keeps the repository knowledge cache bounded', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return new Response('const cacheEntry = true;', { status: 200 });
  };
  const now = () => 1900000000010;

  for (let index = 0; index < 257; index += 1) {
    await getPropardCodeInfo({
      scope: 'groups',
      query: `bounded-cache-regression-${index}`,
      now,
      fetchImpl
    });
  }

  const callsAfterFill = calls;
  await getPropardCodeInfo({
    scope: 'groups',
    query: 'bounded-cache-regression-0',
    now,
    fetchImpl
  });

  assert.equal(calls, callsAfterFill + 1);
});
