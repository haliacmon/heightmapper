export type Handler = (c: Context) => Response | Promise<Response> | undefined | Promise<Response | undefined>;

export class Context {
  constructor(public req: Request, public path: string, public matchedRoute: string) {}

  text(body: string, status = 200, headers: Record<string, string> = {}) {
    return new Response(body, {
      status,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        ...headers
      }
    });
  }
}

type Route = {
  method: string | null;
  path: string;
  handler: Handler;
};

function matchRoute(routePath: string, requestPath: string) {
  if (routePath.endsWith('*')) {
    const base = routePath.slice(0, -1);
    if (base === '') return true;
    return requestPath.startsWith(base);
  }
  return routePath === requestPath;
}

export class Hono {
  private routes: Route[] = [];
  private notFoundHandler: Handler = (c) => c.text('Not Found', 404);

  get(path: string, handler: Handler) {
    this.routes.push({ method: 'GET', path, handler });
    return this;
  }

  use(path: string, handler: Handler) {
    this.routes.push({ method: null, path, handler });
    return this;
  }

  notFound(handler: Handler) {
    this.notFoundHandler = handler;
    return this;
  }

  private async dispatch(request: Request) {
    const url = new URL(request.url);
    const pathname = url.pathname || '/';
    const method = request.method === 'HEAD' ? 'GET' : request.method;

    for (const route of this.routes) {
      if (route.method && route.method !== method) {
        continue;
      }
      if (!matchRoute(route.path, pathname)) {
        continue;
      }
      const context = new Context(request, pathname, route.path);
      const response = await route.handler(context);
      if (response) {
        return response;
      }
    }

    const context = new Context(request, pathname, '');
    const fallback = await this.notFoundHandler(context);
    return fallback ?? context.text('Not Found', 404);
  }

  fetch = (request: Request) => this.dispatch(request);
}
