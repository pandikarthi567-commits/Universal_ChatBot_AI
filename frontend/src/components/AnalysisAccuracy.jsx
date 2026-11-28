import { useId, useState } from "react";

const routePattern = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE)\s+(\/\S*)$/i;

function routeKey(method, path) {
  return method.toUpperCase() + " " + path;
}

export default function AnalysisAccuracy({ routes }) {
  const inputId = useId();
  const [reference, setReference] = useState("");
  const [result, setResult] = useState(null);

  function evaluate(event) {
    event.preventDefault();
    const lines = reference.trim().split(/\r?\n/).filter(line => line.trim());
    const parsed = lines.map(line => line.trim().match(routePattern));
    if (!parsed.length || parsed.some(item => !item)) {
      setResult({ error: "Enter one expected method and path per line, for example GET /products." });
      return;
    }
    const expected = new Set(parsed.map(([,method,path])=>routeKey(method,path)));
    const discovered = new Set(routes.filter(route=>route?.method && route?.path).map(route=>routeKey(route.method,route.path)));
    const missing = [...expected].filter(route=>!discovered.has(route));
    const extra = [...discovered].filter(route=>!expected.has(route));
    const matched = expected.size - missing.length;
    const score = 200 * matched / (expected.size + discovered.size);
    setResult({ score, matched, missing, extra });
  }

  return <form onSubmit={evaluate} className="space-y-2 rounded-xl border border-indigo-300/40 bg-charcoal-900 p-3 text-ink">
    <h3 className="font-bold">Endpoint discovery verification</h3>
    <p className="text-sm text-steel-400">Target: 99% F1. Compare the discovered endpoints with an independently verified list of all expected endpoints.</p>
    <label htmlFor={inputId} className="block text-sm font-semibold">Expected endpoints</label>
    <textarea id={inputId} rows={3} maxLength={100000} value={reference} onChange={event=>{setReference(event.target.value);setResult(null);}}
      placeholder={"GET /products\nPOST /orders"} className="w-full rounded-lg border border-indigo-300/50 bg-charcoal-900 p-2 font-mono text-sm"/>
    <button className="studio-secondary" type="submit">Verify discovery</button>
    {result?.error && <p role="alert" className="text-sm text-rose-600">{result.error}</p>}
    {result && !result.error && <div role="status" className="space-y-1 text-sm">
      <p><strong>{result.score.toFixed(2)}% F1</strong> · {result.score>=99?"Target met":"Below target"}</p>
      <p>{result.matched} matched · {result.missing.length} missing · {result.extra.length} unexpected</p>
      {result.missing.length>0 && <p className="break-words">Missing: {result.missing.join(", ")}</p>}
      {result.extra.length>0 && <p className="break-words">Unexpected: {result.extra.join(", ")}</p>}
    </div>}
    {!result && <p className="text-sm text-steel-400">Accuracy has not been verified.</p>}
  </form>;
}
