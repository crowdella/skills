// Tiny logic-light template engine for the lite components. No dependencies.
//   {{path.to.value}}          escaped output        {{{path}}}   raw HTML (only for values the build made safe)
//   {{#each list}}…{{/each}}   loop; inside, names resolve on the item first, then outward; {{this}}, {{@index}}, {{@first}}, {{@last}}
//   {{#if path}}…{{else}}…{{/if}}  {{#unless path}}…{{/unless}}
//   {{t "key" name=path n=3}}  UI string from the page language, placeholders filled (escaped)
//   {{icon "name"}}            inline sprite reference
//   {{> partial}}              include another component
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function parse(src) {
  const root = { type: 'root', children: [] }; const stack = [root];
  const re = /\{\{\{\s*([\w.@]+)\s*\}\}\}|\{\{\s*([#/>]?)\s*([^}]*?)\s*\}\}/g;
  let last = 0, m;
  const top = () => stack[stack.length - 1];
  const push = (n) => (top().inElse ? top().elseChildren : top().children).push(n);
  while ((m = re.exec(src))) {
    if (m.index > last) push({ type: 'text', value: src.slice(last, m.index) });
    last = re.lastIndex;
    if (m[1]) { push({ type: 'raw', path: m[1] }); continue; }
    const [sigil, body] = [m[2], m[3]];
    if (sigil === '#') {
      const [kind, arg] = body.split(/\s+/, 2);
      const node = { type: kind, path: arg, children: [], elseChildren: [], inElse: false };
      push(node); stack.push(node);
    } else if (sigil === '/') {
      const node = stack.pop();
      if (!node || node.type !== body) throw new Error(`Template: {{/${body}}} closes {{#${node?.type}}}`);
      delete node.inElse;
    } else if (sigil === '>') push({ type: 'partial', name: body });
    else if (body === 'else') top().inElse = true;
    else if (body.startsWith('t ') || body.startsWith('icon ')) push({ type: 'helper', body });
    else push({ type: 'var', path: body });
  }
  if (stack.length !== 1) throw new Error(`Template: unclosed {{#${top().type}}}`);
  if (last < src.length) push({ type: 'text', value: src.slice(last) });
  return root;
}

function lookup(scopes, path) {
  if (path === 'this') return scopes[0] && typeof scopes[0] === 'object' && 'this' in scopes[0] ? scopes[0].this : scopes[0];
  const parts = path.split('.');
  for (const s of scopes) {
    if (s && typeof s === 'object' && parts[0] in s) return parts.reduce((o, k) => (o == null ? o : o[k]), s);
  }
  return undefined;
}
const truthy = (v) => (Array.isArray(v) ? v.length > 0 : !!v);

export function createRenderer({ partials = {}, strings = {}, iconHref = '' }) {
  const cache = new Map();
  const tree = (name, src) => { if (!cache.has(name)) cache.set(name, parse(src)); return cache.get(name); };
  function helper(body, scopes) {
    const args = body.match(/"[^"]*"|\S+/g); const name = args.shift();
    const first = args.shift()?.replace(/^"|"$/g, '');
    if (name === 'icon') { const id = /^"/.test(body.split(/\s+/)[1]) ? first : (lookup(scopes, first) ?? first); return `<svg class="icon" aria-hidden="true"><use href="${esc(iconHref)}#${esc(id)}"/></svg>`; }
    let s = strings[first];
    if (s === undefined) throw new Error(`Missing UI string "${first}"`);
    for (const a of args) {
      const [k, v] = a.split('=');
      const val = /^".*"$/.test(v) ? v.slice(1, -1) : /^\d+$/.test(v) ? v : lookup(scopes, v);
      s = s.replace(`{${k}}`, val ?? '');
    }
    return esc(s);
  }
  function run(node, scopes) {
    let out = '';
    for (const n of node.children) {
      if (n.type === 'text') out += n.value;
      else if (n.type === 'var') out += esc(lookup(scopes, n.path));
      else if (n.type === 'raw') out += lookup(scopes, n.path) ?? '';
      else if (n.type === 'helper') out += helper(n.body, scopes);
      else if (n.type === 'partial') {
        if (!(n.name in partials)) throw new Error(`Unknown component "${n.name}"`);
        out += run(tree(n.name, partials[n.name]), scopes);
      } else if (n.type === 'if' || n.type === 'unless') {
        const ok = truthy(lookup(scopes, n.path)) === (n.type === 'if');
        out += run({ children: ok ? n.children : n.elseChildren }, scopes);
      } else if (n.type === 'each') {
        const list = lookup(scopes, n.path) || [];
        list.forEach((item, i) => {
          const meta = { '@index': i, '@first': i === 0, '@last': i === list.length - 1 };
          out += run({ children: n.children }, [typeof item === 'object' ? { ...meta, ...item } : { ...meta, this: item }, ...scopes]);
        });
        if (!list.length) out += run({ children: n.elseChildren }, scopes);
      }
    }
    return out;
  }
  return (name, data) => {
    if (!(name in partials)) throw new Error(`Unknown component "${name}"`);
    return run(tree(name, partials[name]), [data]);
  };
}
