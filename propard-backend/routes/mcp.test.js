const test = require('node:test');
const assert = require('node:assert/strict');

const mcpRouter = require('./mcp');

test('MCP tools declare OAuth scopes and read-only behavior', () => {
  assert.equal(mcpRouter.tools.length, 3);

  const expected = new Map([
    ['propard_get_my_profile', 'profile.read'],
    ['propard_list_friends', 'friends.read'],
    ['propard_list_groups', 'groups.read']
  ]);

  for (const tool of mcpRouter.tools) {
    assert.equal(expected.get(tool.name), tool._meta.securitySchemes[0].scopes[0]);
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.ok(tool.outputSchema);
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
