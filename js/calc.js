// Calculator engine: tokenizer + shunting-yard. No eval.
const PREC = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "u-": 3 };

export function tokenize(src) {
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s+/g, "");
  const out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const num = s.slice(i, j);
      if ((num.match(/\./g) || []).length > 1) throw new Error("bad number");
      out.push({ t: "n", v: parseFloat(num) });
      i = j;
    } else if ("+-*/%()".includes(ch)) {
      const prev = out[out.length - 1];
      const unary = ch === "-" && (!prev || (prev.t === "o") || prev.v === "(");
      out.push(unary ? { t: "o", v: "u-" } : ch === "(" || ch === ")" ? { t: "p", v: ch } : { t: "o", v: ch });
      i++;
    } else {
      throw new Error("bad character");
    }
  }
  return out;
}

export function evaluate(src) {
  const out = [], ops = [];
  for (const tok of tokenize(src)) {
    if (tok.t === "n") out.push(tok);
    else if (tok.t === "o") {
      while (ops.length) {
        const top = ops[ops.length - 1];
        if (top.t === "o" && (tok.v === "u-" ? PREC[top.v] > PREC[tok.v] : PREC[top.v] >= PREC[tok.v])) out.push(ops.pop());
        else break;
      }
      ops.push(tok);
    } else if (tok.v === "(") ops.push(tok);
    else {
      while (ops.length && ops[ops.length - 1].v !== "(") out.push(ops.pop());
      if (!ops.length) throw new Error("unbalanced");
      ops.pop();
    }
  }
  while (ops.length) {
    const op = ops.pop();
    if (op.v === "(") throw new Error("unbalanced");
    out.push(op);
  }
  const st = [];
  for (const tok of out) {
    if (tok.t === "n") { st.push(tok.v); continue; }
    if (tok.v === "u-") { if (!st.length) throw new Error("syntax"); st.push(-st.pop()); continue; }
    const b = st.pop(), a = st.pop();
    if (a === undefined || b === undefined) throw new Error("syntax");
    st.push(tok.v === "+" ? a + b : tok.v === "-" ? a - b : tok.v === "*" ? a * b : tok.v === "/" ? a / b : a % b);
  }
  if (st.length !== 1 || !Number.isFinite(st[0])) throw new Error("syntax");
  return Math.round(st[0] * 1e10) / 1e10;
}
