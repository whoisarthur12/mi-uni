// Plantillas y teclado de símbolos del editor de ecuaciones (CONTEXT §9.15, ADR-021).
// «⬚» marca una casilla por llenar: la primera recibe lo seleccionado; el cursor salta a la siguiente casilla vacía.
// MathJax dibuja «⬚» como un cuadrito, así se ve dónde falta algo, como en un editor visual.
import { PLACEHOLDER as P } from './render.js';

// [etiqueta para el botón (LaTeX que se dibuja en él), LaTeX que se inserta, nombre accesible]
export const GRUPOS = [
  { id: 'basico', nombre: 'Básico', items: [
    [String.raw`\frac{a}{b}`, String.raw`\frac{⬚}{⬚}`, 'Fracción'],
    ['x^{n}', '⬚^{⬚}', 'Potencia'], ['x_{i}', '⬚_{⬚}', 'Subíndice'],
    [String.raw`\sqrt{x}`, String.raw`\sqrt{⬚}`, 'Raíz cuadrada'], [String.raw`\sqrt[n]{x}`, String.raw`\sqrt[⬚]{⬚}`, 'Raíz enésima'],
    [String.raw`\left(x\right)`, String.raw`\left( ⬚ \right)`, 'Paréntesis que crecen'], [String.raw`\left|x\right|`, String.raw`\left| ⬚ \right|`, 'Valor absoluto'],
    [String.raw`\pm`, String.raw`\pm `, 'Más o menos'], [String.raw`\times`, String.raw`\times `, 'Por'], [String.raw`\div`, String.raw`\div `, 'Entre'],
    [String.raw`\cdot`, String.raw`\cdot `, 'Punto (producto)'], [String.raw`\neq`, String.raw`\neq `, 'Distinto'], [String.raw`\approx`, String.raw`\approx `, 'Aproximadamente'],
    [String.raw`\leq`, String.raw`\leq `, 'Menor o igual'], [String.raw`\geq`, String.raw`\geq `, 'Mayor o igual'], [String.raw`\infty`, String.raw`\infty `, 'Infinito'],
    [String.raw`x^{2}`, '^{2}', 'Al cuadrado'], [String.raw`\%`, String.raw`\%`, 'Por ciento'], [String.raw`a^{\circ}`, String.raw`^{\circ}`, 'Grados'],
  ] },
  { id: 'calculo', nombre: 'Cálculo', items: [
    [String.raw`\int`, String.raw`\int ⬚ \, d⬚`, 'Integral'], [String.raw`\int_{a}^{b}`, String.raw`\int_{⬚}^{⬚} ⬚ \, d⬚`, 'Integral definida'],
    [String.raw`\iint`, String.raw`\iint_{⬚} ⬚ \, dA`, 'Integral doble'], [String.raw`\oint`, String.raw`\oint_{⬚} ⬚ \, ds`, 'Integral de línea'],
    [String.raw`\lim_{x\to a}`, String.raw`\lim_{⬚ \to ⬚} ⬚`, 'Límite'], [String.raw`\sum_{i=1}^{n}`, String.raw`\sum_{⬚=⬚}^{⬚} ⬚`, 'Sumatoria'],
    [String.raw`\prod`, String.raw`\prod_{⬚=⬚}^{⬚} ⬚`, 'Productoria'], [String.raw`\frac{dy}{dx}`, String.raw`\frac{d⬚}{d⬚}`, 'Derivada'],
    [String.raw`\frac{\partial f}{\partial x}`, String.raw`\frac{\partial ⬚}{\partial ⬚}`, 'Derivada parcial'], [String.raw`f'(x)`, "⬚'(⬚)", 'Prima'],
    [String.raw`\nabla`, String.raw`\nabla `, 'Nabla'], [String.raw`\Delta x`, String.raw`\Delta ⬚`, 'Incremento'],
    [String.raw`\to`, String.raw`\to `, 'Tiende a'], [String.raw`e^{x}`, 'e^{⬚}', 'Exponencial'], [String.raw`\ln`, String.raw`\ln ⬚`, 'Logaritmo natural'],
    [String.raw`\log_{b}`, String.raw`\log_{⬚} ⬚`, 'Logaritmo en base'],
  ] },
  { id: 'matrices', nombre: 'Matrices', items: [
    [String.raw`\begin{pmatrix}a&b\\c&d\end{pmatrix}`, String.raw`\begin{pmatrix} ⬚ & ⬚ \\ ⬚ & ⬚ \end{pmatrix}`, 'Matriz 2 × 2'],
    [String.raw`\begin{bmatrix}a&b&c\\d&e&f\\g&h&i\end{bmatrix}`, String.raw`\begin{bmatrix} ⬚ & ⬚ & ⬚ \\ ⬚ & ⬚ & ⬚ \\ ⬚ & ⬚ & ⬚ \end{bmatrix}`, 'Matriz 3 × 3'],
    [String.raw`\begin{vmatrix}a&b\\c&d\end{vmatrix}`, String.raw`\begin{vmatrix} ⬚ & ⬚ \\ ⬚ & ⬚ \end{vmatrix}`, 'Determinante'],
    [String.raw`\begin{cases}x\\y\end{cases}`, String.raw`\begin{cases} ⬚ \\ ⬚ \end{cases}`, 'Sistema o función por partes'],
    [String.raw`\vec{v}`, String.raw`\vec{⬚}`, 'Vector'], [String.raw`\overline{AB}`, String.raw`\overline{⬚}`, 'Barra encima'],
    [String.raw`A^{T}`, '⬚^{T}', 'Traspuesta'], [String.raw`A^{-1}`, '⬚^{-1}', 'Inversa'],
  ] },
  { id: 'estadistica', nombre: 'Estadística', items: [
    [String.raw`\bar{x}`, String.raw`\bar{⬚}`, 'Media (barra)'], [String.raw`\hat{p}`, String.raw`\hat{⬚}`, 'Estimador (gorro)'],
    [String.raw`\binom{n}{k}`, String.raw`\binom{⬚}{⬚}`, 'Combinaciones'], [String.raw`P(A\mid B)`, String.raw`P(⬚ \mid ⬚)`, 'Probabilidad condicional'],
    [String.raw`\mathbb{E}[X]`, String.raw`\mathbb{E}[⬚]`, 'Esperanza'], [String.raw`\sigma^{2}`, String.raw`\sigma^{2}`, 'Varianza'],
    [String.raw`\bar{x}=\frac{1}{n}\sum x_i`, String.raw`\bar{x} = \frac{1}{n} \sum_{i=1}^{n} x_i`, 'Fórmula de la media'],
    [String.raw`s=\sqrt{\frac{\sum(x_i-\bar{x})^2}{n-1}}`, String.raw`s = \sqrt{\frac{\sum_{i=1}^{n} (x_i - \bar{x})^2}{n-1}}`, 'Desviación estándar muestral'],
    [String.raw`z=\frac{x-\mu}{\sigma}`, String.raw`z = \frac{x - \mu}{\sigma}`, 'Puntuación z'],
    [String.raw`f(x)=\frac{1}{\sigma\sqrt{2\pi}}e^{\ldots}`, String.raw`f(x) = \frac{1}{\sigma \sqrt{2\pi}} e^{-\frac{(x-\mu)^2}{2\sigma^2}}`, 'Distribución normal'],
    [String.raw`n!`, '⬚!', 'Factorial'],
  ] },
  { id: 'griego', nombre: 'Griego', items: [
    ...Object.entries({ alpha: 'alfa', beta: 'beta', gamma: 'gamma', delta: 'delta', epsilon: 'épsilon', theta: 'theta', lambda: 'lambda', mu: 'mi', pi: 'pi', rho: 'ro', sigma: 'sigma', tau: 'tau', phi: 'fi', omega: 'omega' })
      .map(([l, es]) => [`\\${l}`, `\\${l} `, `Letra ${es}`]),
    ...Object.entries({ Gamma: 'gamma', Delta: 'delta', Theta: 'theta', Lambda: 'lambda', Sigma: 'sigma', Phi: 'fi', Omega: 'omega' }).map(([l, es]) => [`\\${l}`, `\\${l} `, `Letra ${es} mayúscula`]),
  ] },
  { id: 'conjuntos', nombre: 'Conjuntos y lógica', items: [
    [String.raw`\in`, String.raw`\in `, 'Pertenece'], [String.raw`\notin`, String.raw`\notin `, 'No pertenece'], [String.raw`\subset`, String.raw`\subset `, 'Subconjunto'],
    [String.raw`\subseteq`, String.raw`\subseteq `, 'Subconjunto o igual'], [String.raw`\cup`, String.raw`\cup `, 'Unión'], [String.raw`\cap`, String.raw`\cap `, 'Intersección'],
    [String.raw`\emptyset`, String.raw`\emptyset `, 'Conjunto vacío'], [String.raw`\mathbb{R}`, String.raw`\mathbb{R}`, 'Reales'], [String.raw`\mathbb{N}`, String.raw`\mathbb{N}`, 'Naturales'],
    [String.raw`\mathbb{Z}`, String.raw`\mathbb{Z}`, 'Enteros'], [String.raw`\mathbb{Q}`, String.raw`\mathbb{Q}`, 'Racionales'], [String.raw`\forall`, String.raw`\forall `, 'Para todo'],
    [String.raw`\exists`, String.raw`\exists `, 'Existe'], [String.raw`\Rightarrow`, String.raw`\Rightarrow `, 'Implica'], [String.raw`\Leftrightarrow`, String.raw`\Leftrightarrow `, 'Si y solo si'],
    [String.raw`\neg`, String.raw`\neg `, 'Negación'], [String.raw`\land`, String.raw`\land `, 'Y lógico'], [String.raw`\lor`, String.raw`\lor `, 'O lógico'],
    [String.raw`\{x\mid x>0\}`, String.raw`\{ ⬚ \mid ⬚ \}`, 'Conjunto por comprensión'],
  ] },
  { id: 'formulas', nombre: 'Fórmulas', items: [
    [String.raw`x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}`, String.raw`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`, 'Fórmula general (cuadrática)'],
    [String.raw`a^2+b^2=c^2`, 'a^2 + b^2 = c^2', 'Pitágoras'], [String.raw`\sin^2\theta+\cos^2\theta=1`, String.raw`\sin^2\theta + \cos^2\theta = 1`, 'Identidad pitagórica'],
    [String.raw`m=\frac{y_2-y_1}{x_2-x_1}`, String.raw`m = \frac{y_2 - y_1}{x_2 - x_1}`, 'Pendiente'], [String.raw`A=\pi r^2`, String.raw`A = \pi r^2`, 'Área del círculo'],
    [String.raw`F=ma`, 'F = m a', 'Segunda ley de Newton'], [String.raw`E=mc^2`, 'E = mc^2', 'Masa y energía'],
    [String.raw`PV=nRT`, 'PV = nRT', 'Gases ideales'], [String.raw`A=P(1+\frac{r}{n})^{nt}`, String.raw`A = P\left(1 + \frac{r}{n}\right)^{nt}`, 'Interés compuesto'],
    [String.raw`\sin`, String.raw`\sin ⬚`, 'Seno'], [String.raw`\cos`, String.raw`\cos ⬚`, 'Coseno'], [String.raw`\tan`, String.raw`\tan ⬚`, 'Tangente'],
  ] },
];

/**
 * Inserta `plantilla` en `texto` reemplazando [inicio, fin). Lo seleccionado va a la primera casilla.
 * Devuelve el texto nuevo y la selección: la siguiente casilla vacía (para escribir encima) o el final de lo insertado.
 */
export function insertar(texto, inicio, fin, plantilla) {
  const sel = texto.slice(inicio, fin);
  let trozo = plantilla;
  if (sel && trozo.includes(P)) trozo = trozo.replace(P, sel);
  // Un comando que acaba en letra necesita un espacio antes de una letra que lo siga (\alpha x, no \alphax).
  const despues = texto.slice(fin, fin + 1);
  if (/\\[a-zA-Z]+$/.test(trozo) && /[a-zA-Z]/.test(despues)) trozo += ' ';
  const nuevo = texto.slice(0, inicio) + trozo + texto.slice(fin);
  const casilla = trozo.indexOf(P);
  if (casilla >= 0) return { texto: nuevo, seleccion: [inicio + casilla, inicio + casilla + 1] };
  return { texto: nuevo, seleccion: [inicio + trozo.length, inicio + trozo.length] };
}

/** La siguiente casilla «⬚» desde `desde` (vuelve al principio al llegar al final); null si no hay. */
export function siguienteCasilla(texto, desde) {
  let i = texto.indexOf(P, desde); if (i < 0) i = texto.indexOf(P);
  return i < 0 ? null : [i, i + 1];
}
export const casillasVacias = (texto) => [...String(texto)].filter((c) => c === P).length;
