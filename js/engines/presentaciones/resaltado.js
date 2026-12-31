// Resaltado de código para diapositivas (CONTEXT §9.14): un tokenizador pequeño por familia de lenguajes.
// Tipos: 'clave', 'cadena', 'comentario', 'numero', 'texto'. No pretende ser un analizador: colorea lo que se lee mejor.
const CLAVES = {
  js: 'async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield',
  py: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield print self',
  java: 'abstract boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch this throw throws true false try void while String System var',
  c: 'auto bool break case char const continue default do double else enum extern float for goto if include define int long namespace new nullptr private public return short signed sizeof static struct switch template this true false typedef union unsigned using void volatile while class std cout cin endl printf scanf',
  sql: 'select from where and or not insert into values update set delete create table drop alter join left right inner outer on group by order having as distinct limit offset null is in between like count sum avg min max primary key foreign references',
  sh: 'if then else elif fi for in do done while case esac function return echo export cd ls sudo git npm',
  css: 'color background margin padding display flex grid border font width height position absolute relative none auto important',
};
const ALIAS = { javascript: 'js', ts: 'js', typescript: 'js', jsx: 'js', json: 'js', python: 'py', python3: 'py', 'c++': 'c', cpp: 'c', 'c#': 'java', cs: 'java', csharp: 'java', kotlin: 'java', php: 'js', bash: 'sh', shell: 'sh', zsh: 'sh', html: 'html', xml: 'html', scss: 'css', mysql: 'sql', postgres: 'sql', r: 'py' };
const COMENTARIO = { js: ['//', '/*'], java: ['//', '/*'], c: ['//', '/*'], css: [null, '/*'], py: ['#', null], sh: ['#', null], sql: ['--', '/*'] };

export const familia = (lang) => (CLAVES[lang] ? lang : ALIAS[lang] || (lang === 'html' ? 'html' : null));

/** Una línea de código → tokens [{ texto, tipo }]. `estado` lleva un comentario de bloque abierto entre líneas. */
export function tokensLinea(linea, lang, estado = { bloque: false }) {
  const fam = familia(lang); const out = []; const push = (texto, tipo) => { if (!texto) return; const u = out[out.length - 1]; if (u && u.tipo === tipo) u.texto += texto; else out.push({ texto, tipo }); };
  if (!fam) { push(linea, 'texto'); return out; }
  if (fam === 'html') {
    const re = /(<!--.*?-->)|(<\/?[\w-]+)|("[^"]*"|'[^']*')|(\/?>)/g; let k = 0, m;
    while ((m = re.exec(linea))) { push(linea.slice(k, m.index), 'texto'); push(m[0], m[1] ? 'comentario' : m[3] ? 'cadena' : 'clave'); k = re.lastIndex; }
    push(linea.slice(k), 'texto'); return out;
  }
  const claves = new Set(CLAVES[fam].split(' ')); const [unaLinea, bloque] = COMENTARIO[fam] || [];
  let i = 0;
  while (i < linea.length) {
    if (estado.bloque) { const j = linea.indexOf('*/', i); if (j < 0) { push(linea.slice(i), 'comentario'); return out; } push(linea.slice(i, j + 2), 'comentario'); i = j + 2; estado.bloque = false; continue; }
    const resto = linea.slice(i);
    if (unaLinea && resto.startsWith(unaLinea)) { push(resto, 'comentario'); return out; }
    if (bloque && resto.startsWith(bloque)) { estado.bloque = true; push('/*', 'comentario'); i += 2; continue; }
    const c = linea[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1; while (j < linea.length && linea[j] !== c) j += linea[j] === '\\' ? 2 : 1;
      push(linea.slice(i, j + 1), 'cadena'); i = j + 1; continue;
    }
    const num = resto.match(/^\d[\d_]*(\.\d+)?([eE][+-]?\d+)?/);
    if (num && !/\w/.test(linea[i - 1] || '')) { push(num[0], 'numero'); i += num[0].length; continue; }
    const pal = resto.match(/^[A-Za-z_$][\w$]*/);
    if (pal) { push(pal[0], claves.has(fam === 'sql' ? pal[0].toLowerCase() : pal[0]) ? 'clave' : 'texto'); i += pal[0].length; continue; }
    push(c, 'texto'); i++;
  }
  return out;
}

export function tokensCodigo(texto, lang) { const estado = { bloque: false }; return String(texto).split('\n').map((l) => tokensLinea(l, lang, estado)); }
