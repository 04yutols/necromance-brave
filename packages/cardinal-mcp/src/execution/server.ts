import { createServer } from 'node:http';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { ListToolsRequestSchema, CallToolRequestSchema, ListResourcesRequestSchema, ReadResourceRequestSchema, ListResourceTemplatesRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { EXECUTION_TOOLS, EXECUTION_RESOURCE_URIS, callExecutionTool, readExecutionResource, executionFailure } from './api.js';
export function createExecutionServer() {
  const server = new Server({ name: 'cardinal-necromance-execution', version: '1.0.0' }, { capabilities: { tools: {}, resources: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: EXECUTION_TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async request => {
    try { const result = callExecutionTool(request.params.name, request.params.arguments ?? {}); return { ...(result.passed === false ? { isError: true } : {}), structuredContent: result, content: [{ type: 'text' as const, text: JSON.stringify(result) }] }; }
    catch (e) { return { isError: true, content: [{ type: 'text' as const, text: e instanceof Error ? e.message : String(e) }] }; }
  });
  server.setRequestHandler(ListResourcesRequestSchema, async () => ({ resources: EXECUTION_RESOURCE_URIS.map(uri => ({ uri, name: uri, mimeType: 'application/json' })) }));
  server.setRequestHandler(ReadResourceRequestSchema, async request => ({ contents: [{ uri: request.params.uri, mimeType: 'application/json', text: JSON.stringify(readExecutionResource(request.params.uri)) }] }));
  server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({ resourceTemplates: [] })); return server;
}
export async function startExecutionStdio() { await createExecutionServer().connect(new StdioServerTransport()); }
export async function startExecutionSse(port = 0) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) executionFailure('INVALID_PORT', 'SSE port must be an integer from 0 to 65535');
  const sessions = new Map<string, SSEServerTransport>();
  const http = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    try {
      if (req.method === 'GET' && url.pathname === '/sse') {
        const bound = (http.address() as { port: number }).port;
        const transport = new SSEServerTransport('/messages', res, { enableDnsRebindingProtection: true, allowedHosts: ['127.0.0.1', 'localhost', '127.0.0.1:' + bound, 'localhost:' + bound] });
        sessions.set(transport.sessionId, transport); transport.onclose = () => sessions.delete(transport.sessionId);
        await createExecutionServer().connect(transport);
      } else if (req.method === 'POST' && url.pathname === '/messages') {
        const transport = sessions.get(url.searchParams.get('sessionId') ?? '');
        if (transport) await transport.handlePostMessage(req, res); else { res.writeHead(404); res.end('UNKNOWN_SESSION'); }
      } else { res.writeHead(404); res.end('UNKNOWN_ENDPOINT'); }
    } catch { if (!res.headersSent) res.writeHead(500); res.end('EXECUTION_TRANSPORT_ERROR'); }
  });
  await new Promise<void>((resolve, reject) => { http.once('error', reject); http.listen(port, '127.0.0.1', resolve); }); return http;
}
