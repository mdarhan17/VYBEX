import { z } from 'zod';
import { registry } from './route.js';
const js = (s: z.ZodType) => { const r = z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>; delete r.$schema; return r; };
/** Built from the same schemas that validate requests, so the docs cannot drift from the code. */
export function openapi() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of registry) {
    const path = `/api${r.tag}${r.path === '/' ? '' : r.path}`.replace(/:(\w+)/g, '{$1}');
    const params = (['path', 'query'] as const).flatMap((where) => {
      const s = where === 'path' ? r.params : r.query; if (!s) return [];
      const j = js(s) as { properties?: Record<string, unknown>; required?: string[] };
      return Object.entries(j.properties ?? {}).map(([name, schema]) => ({ name, in: where, required: where === 'path' || Boolean(j.required?.includes(name)), schema }));
    });
    const body = r.multipart ? { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } } } : r.body ? { 'application/json': { schema: js(r.body) } } : null;
    (paths[path] ??= {})[r.method] = {
      tags: [r.tag.slice(1)], summary: r.summary, description: `Access: ${r.auth}`, parameters: params, ...(body ? { requestBody: { required: true, content: body } } : {}),
      ...(r.auth === 'none' ? {} : { security: [{ bearer: [] }] }), responses: { [r.status]: { description: 'Success (204 when there is nothing to return)' }, default: { description: 'Error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } } },
    };
  }
  return { openapi: '3.1.0', info: { title: 'VYBEX API', version: '0.1.0' }, paths, components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } }, schemas: { Error: { type: 'object', properties: { error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, details: {} } } } } } } };
}
