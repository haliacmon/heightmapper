import { resolve } from 'path';
import { Context, Handler } from './index';

type ServeStaticOptions = {
  path?: string;
  root?: string;
};

export const serveStatic = (options: ServeStaticOptions): Handler => {
  const staticPath = options.path ? resolve(options.path) : null;
  const rootPath = options.root ? resolve(options.root) : null;

  return async (c: Context) => {
    let targetPath: string | null = null;

    if (staticPath) {
      targetPath = staticPath;
    } else if (rootPath) {
      const sanitized = c.path.startsWith('/') ? c.path.slice(1) : c.path;
      const resolved = resolve(rootPath, sanitized);
      if (!resolved.startsWith(rootPath)) {
        return undefined;
      }
      targetPath = resolved;
    }

    if (!targetPath) {
      return undefined;
    }

    const file = Bun.file(targetPath);
    if (!(await file.exists())) {
      return undefined;
    }

    const type = file.type || 'application/octet-stream';
    return new Response(file, {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=3600'
      }
    });
  };
};
