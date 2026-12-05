// Genera src/stamp-icons.ts con los trazos de los íconos de sello del builder,
// tomados de la misma versión de lucide-react que usa apps/web (así el sello del
// pass de Wallet es idéntico al de la vista previa). Correr tras subir lucide-react:
//   pnpm --filter @sellio/wallet-render icons
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const lucideDir = join(root, 'apps', 'web', 'node_modules', 'lucide-react');
const version = JSON.parse(readFileSync(join(lucideDir, 'package.json'), 'utf8')).version;
const index = readFileSync(join(lucideDir, 'dist', 'esm', 'lucide-react.js'), 'utf8');
const catalog = readFileSync(join(root, 'apps', 'web', 'src', 'components', 'cards', 'builder-catalog.ts'), 'utf8');

const catalogBlock = catalog.slice(catalog.indexOf('STAMP_ICON_CATALOG'));
const ids = [...catalogBlock.matchAll(/\{ id: '([a-z0-9-]+)'/g)].map((m) => m[1]).filter((id) => id !== 'custom');

const pascal = (id) =>
  id
    .split('-')
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join('');

const out = {};
for (const id of ids) {
  const name = pascal(id);
  const line = index.split('\n').find((l) => new RegExp(`default as ${name}[,\\s]`).test(l));
  if (!line) throw new Error(`lucide-react ${version} no exporta ${name} (sello ${id})`);
  const file = line.match(/from '\.\/(icons\/[^']+)'/)[1];
  const src = readFileSync(join(lucideDir, 'dist', 'esm', file), 'utf8');
  const start = src.indexOf('createLucideIcon(');
  const arrStart = src.indexOf('[', start);
  const arrEnd = src.lastIndexOf(']);');
  const nodes = Function(`return ${src.slice(arrStart, arrEnd + 1)}`)();
  out[id] = nodes.map(([tag, attrs]) => {
    const { key: _key, ...rest } = attrs;
    return [tag, rest];
  });
}

const body = Object.entries(out)
  .map(([id, nodes]) => `  ${JSON.stringify(id)}: ${JSON.stringify(nodes)},`)
  .join('\n');

writeFileSync(
  join(here, '..', 'src', 'stamp-icons.ts'),
  `// Generado por scripts/generate-icons.mjs — no editar a mano.
// Trazos de lucide-react ${version} (ISC, https://lucide.dev), lienzo 24×24, trazo 2.

export type IconNode = Array<[string, Record<string, string | number>]>;

export const STAMP_ICON_NODES: Record<string, IconNode> = {
${body}
};
`,
);
console.log(`${ids.length} íconos (lucide-react ${version})`);
