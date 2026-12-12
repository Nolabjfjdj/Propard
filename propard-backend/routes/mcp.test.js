const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const mcpRouter = require('./mcp');

test('MCP tools declare OAuth scopes and read-only behavior', () => {
  assert.equal(mcpRouter.tools.length, 9);

  const expected = new Map([
    ['propard_get_my_profile', 'profile.read'],
    ['propard_list_friends', 'friends.read'],
    ['propard_list_groups', 'groups.read'],
    ['propard_get_code_info', 'knowledge.read'],
    ['propard_list_friend_requests', 'friend_requests.read'],
    ['propard_get_group_info', 'groups.read'],
    ['propard_send_friend_request', 'friends.write'],
    ['propard_accept_friend_request', 'friend_requests.write'],
    ['propard_decline_friend_request', 'friend_requests.write']
  ]);

  const groupsTool = mcpRouter.tools.find(tool => tool.name === 'propard_list_groups');
  assert.deepEqual(groupsTool.outputSchema.properties.groups.items.required, [
    'groupId',
    'name',
    'memberCount',
    'myRole'
  ]);

  for (const tool of mcpRouter.tools) {
    assert.equal(expected.get(tool.name), tool._meta.securitySchemes[0].scopes[0]);
    const isWriteTool = ['propard_send_friend_request', 'propard_accept_friend_request', 'propard_decline_friend_request'].includes(tool.name);
    assert.equal(tool.annotations.readOnlyHint, !isWriteTool);
    assert.equal(tool.annotations.destructiveHint, tool.name === 'propard_decline_friend_request');
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.ok(tool.outputSchema);
    assert.equal(tool.outputSchema.type, 'object');
  }
});

test('MCP authentication failures include the ChatGPT OAuth linking metadata', () => {
  const response = {
    headers: {},
    statusCode: null,
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    }
  };

  mcpRouter.toolAuthError(
    response,
    7,
    'friends.read',
    'insufficient_scope',
    'The friends.read permission is required.'
  );

  assert.equal(response.statusCode, 200);
  assert.match(response.headers['WWW-Authenticate'], /resource_metadata=/);
  assert.match(response.body.result._meta['mcp/www_authenticate'][0], /error="insufficient_scope"/);
  assert.match(response.body.result._meta['mcp/www_authenticate'][0], /scope="friends.read"/);
  assert.equal(response.body.result.isError, true);
});

test('MCP protocol version remains explicitly negotiated', () => {
  assert.equal(mcpRouter.MCP_PROTOCOL_VERSION, '2025-03-26');
});

test('MCP discovery is public and tool invocation triggers OAuth linking', async t => {
  const app = express();
  app.use(express.json());
  app.use(mcpRouter);

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/api/mcp`;
  const baseHeaders = {
    Accept: 'application/json, text/event-stream',
    'Content-Type': 'application/json'
  };

  const initialized = await fetch(url, {
    method: 'POST',
    headers: baseHeaders,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: mcpRouter.MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0.0' }
      }
    })
  });

  assert.equal(initialized.status, 200);
  assert.equal((await initialized.json()).result.protocolVersion, mcpRouter.MCP_PROTOCOL_VERSION);

  const listed = await fetch(url, {
    method: 'POST',
    headers: {
      ...baseHeaders,
      'MCP-Protocol-Version': mcpRouter.MCP_PROTOCOL_VERSION
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  });

  assert.equal(listed.status, 200);
  assert.equal((await listed.json()).result.tools.length, 9);

  const called = await fetch(url, {
    method: 'POST',
    headers: {
      ...baseHeaders,
      'MCP-Protocol-Version': mcpRouter.MCP_PROTOCOL_VERSION
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'propard_get_my_profile', arguments: {} }
    })
  });

  const callBody = await called.json();
  assert.equal(called.status, 200);
  assert.match(called.headers.get('www-authenticate'), /resource_metadata=/);
  assert.equal(callBody.result.isError, true);
  assert.match(
    callBody.result._meta['mcp/www_authenticate'][0],
    /error="invalid_token"/
  );
});
