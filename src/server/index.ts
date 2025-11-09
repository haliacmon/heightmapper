import { Hono } from '../../vendor/hono/index';
import { serveStatic } from '../../vendor/hono/bun';

const app = new Hono();

app.get('/', serveStatic({ path: './public/index.html' }));
app.use('/lib/*', serveStatic({ root: './public' }));
app.use('/assets/*', serveStatic({ root: './public' }));
app.use('/scene.yaml', serveStatic({ path: './public/scene.yaml' }));
app.use('/*', serveStatic({ root: './public' }));

app.notFound((c) => c.text('Not Found', 404));

const port = Number(process.env.PORT ?? 3000);

if (import.meta.main) {
  console.log(`Starting Hono server on http://localhost:${port}`);
}

export default {
  port,
  fetch: (request: Request) => app.fetch(request)
};
