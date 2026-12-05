// Lists English UI text that has no entry in a language table.
//   node scripts/find-untranslated.mjs [lang=ko] [--templates]
// English is the key (see src/i18n/index.ts). This collects JSX text, string
// props and strings under UI-ish object keys in screens, components, data and
// navigation, then prints the ones the table lacks, as JSON.
// --templates lists `...${x}...` strings shown in the UI instead: those cannot
// be looked up as they are and need t('… {x} …', { x }) at the call site.
import ts from 'typescript';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const lang = process.argv.find((a) => /^[a-z]{2}$/.test(a)) ?? 'ko';
const wantTemplates = process.argv.includes('--templates');

const DIRS = ['src/screens', 'src/components', 'src/data', 'src/navigation'];
const SKIP_FILES = /admin|Admin|\.test\.|hazelSvg|outfit|repertoire|library\.ts|catalog\.ts/;
const SKIP_ATTRS = new Set(['testID', 'key', 'icon', 'name', 'mood', 'variant', 'framing', 'source', 'nativeID', 'id', 'href', 'uri', 'pose', 'face', 'fur', 'tone', 'kind', 'mode', 'type', 'size', 'route', 'screen', 'keyboardType', 'autoCapitalize', 'autoComplete', 'textContentType', 'returnKeyType', 'accessibilityRole', 'pointerEvents', 'resizeMode', 'ellipsizeMode', 'behavior', 'animationType', 'presentationStyle', 'domain', 'color', 'fill', 'stroke', 'd', 'fontFamily', 'fontWeight', 'textAnchor', 'transform', 'preserveAspectRatio', 'viewBox', 'clipPath', 'stopColor', 'strokeLinecap', 'strokeDasharray']);
const UI_KEYS = new Set(['label', 'title', 'message', 'subtitle', 'sub', 'body', 'detail', 'text', 'hint', 'desc', 'description', 'cta', 'placeholder', 'tip', 'tips', 'caption', 'blurb', 'goal', 'summary', 'heading', 'note', 'prompt', 'say', 'line', 'lines', 'question', 'answer', 'action', 'button', 'empty', 'unit', 'short', 'long', 'why', 'how', 'help', 'headline', 'lead', 'name', 'focus', 'instruction', 'instructions', 'feedback', 'praise', 'nudge', 'tagline']);

const looksLikeText = (s) => {
  const v = s.trim();
  if (!v || !/[A-Za-z]/.test(v)) return false;
  if (/^[a-z0-9_\-:./#@]+$/.test(v)) return false; // identifiers, keys, paths
  if (/^[A-Z0-9_]+$/.test(v) && v.length < 3) return false;
  if (/^(https?:|#[0-9a-f]{3,8}$|rgba?\()/i.test(v)) return false;
  return /\s/.test(v) || /^[A-Z][a-z]/.test(v) || /[.!?…]$/.test(v) || /^[A-Z]{2,}( [A-Z]+)*$/.test(v);
};

const jsxText = (raw) =>
  raw
    .split('\n')
    .map((l, i, all) => (i === 0 ? l.replace(/\s+$/, '') : i === all.length - 1 ? l.replace(/^\s+/, '') : l.trim()))
    .filter((l) => l.length)
    .join(' ')
    .trim();

const found = new Map();
const templates = [];
const add = (s, where) => {
  if (!looksLikeText(s)) return;
  if (!found.has(s)) found.set(s, where);
};

function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|ts)$/.test(f) && !SKIP_FILES.test(p)) scan(p);
  }
}

function scan(file) {
  const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const where = (n) => `${relative(root, file)}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const visit = (n) => {
    if (ts.isJsxText(n)) {
      const v = jsxText(n.text);
      if (v) add(v, where(n));
    } else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      const p = n.parent;
      if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p)) return;
      if (ts.isJsxAttribute(p)) {
        if (!SKIP_ATTRS.has(p.name.getText()) && !/^on[A-Z]|Style$|^style$|Color$/.test(p.name.getText())) add(n.text, where(n));
      } else if (ts.isCallExpression(p) && ['t', 'tr'].includes(p.expression.getText()) && p.arguments[0] === n) {
        add(n.text, where(n));
      } else if (ts.isJsxExpression(p) || ts.isConditionalExpression(p) || ts.isBinaryExpression(p) && ['||', '??'].includes(p.operatorToken.getText())) {
        add(n.text, where(n));
      } else if (ts.isPropertyAssignment(p) && p.initializer === n && UI_KEYS.has(p.name.getText().replace(/['"]/g, ''))) {
        add(n.text, where(n));
      } else if (ts.isArrayLiteralExpression(p) && ts.isPropertyAssignment(p.parent) && UI_KEYS.has(p.parent.name.getText())) {
        add(n.text, where(n));
      } else if (ts.isReturnStatement(p) || ts.isArrowFunction(p)) {
        if (/\s/.test(n.text) && /^[A-Z]/.test(n.text)) add(n.text, where(n));
      }
    } else if (wantTemplates && ts.isTemplateExpression(n)) {
      const p = n.parent;
      const ui = ts.isJsxExpression(p) || ts.isJsxAttribute(p) || (ts.isPropertyAssignment(p) && UI_KEYS.has(p.name.getText()));
      const head = n.head.text + n.templateSpans.map((s) => s.literal.text).join('');
      if (ui && /[A-Za-z]{2,}/.test(head)) templates.push(`${where(n)}  ${n.getText()}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
}

DIRS.forEach((d) => walk(join(root, d)));

if (wantTemplates) {
  console.log(templates.join('\n'));
} else {
  const table = readFileSync(join(root, `src/i18n/${lang}.ts`), 'utf8');
  const keys = new Set([...table.matchAll(/^\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([A-Za-z_$][\w$]*))\s*:/gm)].map((m) => JSON.parse(`"${(m[1] ?? m[2] ?? m[3]).replace(/\\'/g, "'").replace(/"/g, '\\"')}"`)));
  // Rows in src/i18n/extra: ["English", ...]. others.ts has no Korean column.
  const extraDir = join(root, 'src/i18n/extra');
  for (const f of readdirSync(extraDir)) {
    if (!f.endsWith('.ts') || f === 'types.ts' || f === 'index.ts' || (lang === 'ko' && f === 'others.ts')) continue;
    for (const m of readFileSync(join(extraDir, f), 'utf8').matchAll(/^\s*\[("(?:[^"\\]|\\.)*")/gm)) keys.add(JSON.parse(m[1]));
  }
  const missing = [...found.entries()].filter(([s]) => !keys.has(s));
  console.error(`${found.size} strings found, ${missing.length} without a ${lang} entry`);
  console.log(JSON.stringify(Object.fromEntries(missing), null, 1));
}
