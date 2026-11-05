import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { CallToolRequestSchema, ListToolsRequestSchema, ListResourcesRequestSchema, ListResourceTemplatesRequestSchema, ReadResourceRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createServer } from 'node:http';
import { TOOL_DEFINITIONS } from './toolDefinitions.js';
import { RESOURCE_URIS, readCardinalResource } from './resources.js';
import { isNecromanceApiTool } from './necromance.js';
import { isAuthoringTool } from './authoring.js';
export type ToolCaller = (name: string, args: Record<string, unknown>) => Promise<unknown>;
export function createCardinalServer(call: ToolCaller) {
  const server = new Server({ name: 'cardinal-mcp', version: '2.0.0' }, { capabilities: { tools: {}, resources: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOL_DEFINITIONS }));
  server.setRequestHandler(CallToolRequestSchema, async request => {
    try {
      const result = await call(request.params.name, request.params.arguments ?? {});
      return { content: [{ type: 'text' as const, text: JSON.stringify(result) }],
        ...(isNecromanceApiTool(request.params.name) || isAuthoringTool(request.params.name) ? { structuredContent: result as Record<string, unknown> } : {}) };
    }
    catch (error) { return { isError: true, content: [{ type: 'text' as const, text: error instanceof Error ? error.message : String(error) }] }; }
  });
  server.setRequestHandler(ListResourcesRequestSchema, async () => ({ resources: RESOURCE_URIS.map(uri => ({ uri, name: uri,
    description: uri.startsWith('cardinal://necromance/') || uri.startsWith('cardinal://necromance-authoring/') ? 'Necromance versioned authoring resource; not a player knowledge projection' : 'Legacy compatibility resource', mimeType: 'application/json' })) }));
  server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({ resourceTemplates: [
    { uriTemplate: 'cardinal://legacy/v2/floor/{floor}/context-snapshot', name: 'Legacy floor context', mimeType: 'application/json' },
    { uriTemplate: 'cardinal://floor/{floor}/context-snapshot', name: 'Legacy floor context compatibility alias', mimeType: 'application/json' },
  ] }));
  server.setRequestHandler(ReadResourceRequestSchema, async request => ({ contents: [{ uri: request.params.uri, mimeType: 'application/json', text: JSON.stringify(readCardinalResource(request.params.uri)) }] }));
  return server;
}
export async function startStdioServer(call: ToolCaller) { await createCardinalServer(call).connect(new StdioServerTransport()); }
export async function startSseServer(call: ToolCaller, port = 3100) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new RangeError('Invalid port');
  const sessions = new Map<string, SSEServerTransport>();
  const http = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    try {
      if (req.method === 'GET' && url.pathname === '/sse') {
        const transport = new SSEServerTransport('/messages', res, { enableDnsRebindingProtection: true, allowedHosts: ['127.0.0.1', 'localhost', `127.0.0.1:${(http.address() as { port: number }).port}`, `localhost:${(http.address() as { port: number }).port}`] });
        sessions.set(transport.sessionId, transport); transport.onclose = () => sessions.delete(transport.sessionId);
        await createCardinalServer(call).connect(transport);
      } else if (req.method === 'POST' && url.pathname === '/messages') {
        const transport = sessions.get(url.searchParams.get('sessionId') ?? '');
        if (!transport) { res.writeHead(404); res.end('Unknown session'); return; }
        await transport.handlePostMessage(req, res);
      } else { res.writeHead(404); res.end('Not found'); }
    } catch (error) { if (!res.headersSent) res.writeHead(500); res.end('Transport error'); }
  });
  await new Promise<void>((resolve, reject) => { http.once('error', reject); http.listen(port, '127.0.0.1', resolve); });
  return http;
}
