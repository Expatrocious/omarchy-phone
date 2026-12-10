// Calculator engine: tokenizer + shunting-yard. No eval.
// Basic: + − × ÷ % (remainder) and brackets. Scientific (the sideways keypad): ^ powers, ! factorial, √, sin cos tan
// (in degrees or radians), ln, log, abs, π, e and ans (the last answer). Numbers next to brackets, constants or
// functions multiply ("2π", "3(4)", "2sin(30)").
const PREC = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "u-": 3, "^": 4 };
const FUNCS = ["sin", "cos", "tan", "asin", "acos", "atan", "ln", "log", "sqrt", "abs"];
const CONSTS = { pi: Math.PI, e: Math.E };

export function tokenize(src) {
  const s = String(src).replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/\s+/g, "").toLowerCase();
  const out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const num = s.slice(i, j);
      if ((num.match(/\./g) || []).length > 1 || num === ".") throw new Error("bad number");
      out.push({ t: "n", v: parseFloat(num) });
      i = j;
    } else if (/[a-z]/.test(ch)) {
      let j = i;
      while (j < s.length && /[a-z]/.test(s[j])) j++;
      let word = s.slice(i, j);
      // "pie" or "epi" style runs: split known names off the front
      while (word) {
        const name = [...FUNCS, ...Object.keys(CONSTS), "ans"].filter((n) => word.startsWith(n)).sort((a, b) => b.length - a.length)[0];
        if (!name) throw new Error("bad name");
        out.push(FUNCS.includes(name) ? { t: "f", v: name } : name === "ans" ? { t: "a" } : { t: "n", v: CONSTS[name] });
        word = word.slice(name.length);
      }
      i = j;
    } else if ("+-*/%^()!".includes(ch)) {
      const prev = out[out.length - 1];
      const unary = (ch === "-" || ch === "+") && (!prev || prev.t === "o" || prev.t === "f" || prev.v === "(");
      if (unary) { if (ch === "-") out.push({ t: "o", v: "u-" }); }
      else if (ch === "(" || ch === ")") out.push({ t: "p", v: ch });
      else if (ch === "!") out.push({ t: "post", v: "!" });
      else out.push({ t: "o", v: ch });
      i++;
    } else {
      throw new Error("bad character");
    }
  }
  // implicit multiplication: 2π, 3(4), (1)(2), 2sin(30), 3! 2
  const ends = (t) => t.t === "n" || t.t === "a" || t.t === "post" || (t.t === "p" && t.v === ")");
  const starts = (t) => t.t === "n" || t.t === "a" || t.t === "f" || (t.t === "p" && t.v === "(");
  const withMul = [];
  for (const t of out) {
    const prev = withMul[withMul.length - 1];
    if (prev && ends(prev) && starts(t)) withMul.push({ t: "o", v: "*" });
    withMul.push(t);
  }
  return withMul;
}

function factorial(n) {
  if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error("factorial needs a whole number from 0 to 170");
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

/** opts: { deg: true for degrees in sin/cos/tan, ans: the last answer } */
export function evaluate(src, opts = {}) {
  const deg = !!opts.deg, ans = Number.isFinite(opts.ans) ? opts.ans : 0;
  const out = [], ops = [];
  for (const tok of tokenize(src)) {
    if (tok.t === "n") out.push(tok);
    else if (tok.t === "a") out.push({ t: "n", v: ans });
    else if (tok.t === "post") out.push(tok); // postfix binds tightest: straight to the output
    else if (tok.t === "f" || tok.v === "u-") ops.push(tok); // prefix: nothing to its left to finish first
    else if (tok.t === "o") {
      const right = tok.v === "^";
      while (ops.length) {
        const top = ops[ops.length - 1];
        if (top.t === "f" || (top.t === "o" && (right ? PREC[top.v] > PREC[tok.v] : PREC[top.v] >= PREC[tok.v]))) out.push(ops.pop());
        else break;
      }
      ops.push(tok);
    } else if (tok.v === "(") ops.push(tok);
    else {
      while (ops.length && ops[ops.length - 1].v !== "(") out.push(ops.pop());
      if (!ops.length) throw new Error("unbalanced");
      ops.pop();
      if (ops.length && ops[ops.length - 1].t === "f") out.push(ops.pop());
    }
  }
  while (ops.length) {
    const op = ops.pop();
    if (op.v === "(") throw new Error("unbalanced");
    out.push(op);
  }
  const toRad = (x) => (deg ? (x * Math.PI) / 180 : x), fromRad = (x) => (deg ? (x * 180) / Math.PI : x);
  const st = [];
  for (const tok of out) {
    if (tok.t === "n") { st.push(tok.v); continue; }
    if (tok.t === "post" || tok.t === "f" || tok.v === "u-") {
      if (!st.length) throw new Error("syntax");
      const x = st.pop();
      if (tok.t === "post") { st.push(factorial(x)); continue; }
      if (tok.v === "u-") { st.push(-x); continue; }
      const trig = (f) => { const r = f(toRad(x)); return Math.abs(r) < 1e-12 ? 0 : r; };
      st.push({
        sin: () => trig(Math.sin), cos: () => trig(Math.cos),
        tan: () => { const c = Math.cos(toRad(x)); if (Math.abs(c) < 1e-12) throw new Error("undefined"); return trig(Math.tan); },
        asin: () => fromRad(Math.asin(x)), acos: () => fromRad(Math.acos(x)), atan: () => fromRad(Math.atan(x)),
        ln: () => Math.log(x), log: () => Math.log10(x), sqrt: () => Math.sqrt(x), abs: () => Math.abs(x),
      }[tok.v]());
      continue;
    }
    const b = st.pop(), a = st.pop();
    if (a === undefined || b === undefined) throw new Error("syntax");
    st.push(tok.v === "+" ? a + b : tok.v === "-" ? a - b : tok.v === "*" ? a * b : tok.v === "/" ? a / b : tok.v === "^" ? a ** b : a % b);
  }
  if (st.length !== 1 || !Number.isFinite(st[0])) throw new Error("syntax");
  return Number(st[0].toPrecision(12));
}
