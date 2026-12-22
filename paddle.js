let engine;

// Join boxes that sit on the same printed line, left to right.
function toLines(items) {
  const boxes = items.map(i => {
    const ys = i.box.map(p => p[1]);
    return { text: i.text, x: i.box[0][0], y: (Math.min(...ys) + Math.max(...ys)) / 2, h: Math.max(...ys) - Math.min(...ys) };
  }).sort((a, b) => a.y - b.y);
  const lines = [];
  for (const b of boxes) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(b.y - last[0].y) < b.h * 0.6) last.push(b); else lines.push([b]);
  }
  return lines.map(l => l.sort((a, b) => a.x - b.x).map(b => b.text).join(" ")).join("\n");
}

async function load() {
  if (engine) return engine;
  const Paddle = await import("https://cdn.jsdelivr.net/npm/esearch-ocr@5.1.5/dist/esearch-ocr.js");
  if (!window.cv) throw new Error("OpenCV is still loading, wait a few seconds");
  if (window.cv instanceof Promise) window.cv = await window.cv;
  for (let i = 0; !window.cv.Mat && i < 100; i++) await new Promise(r => setTimeout(r, 100));
  ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.17.3/dist/";
  ort.env.wasm.numThreads = 1;
  const base = "https://cdn.jsdelivr.net/npm/paddleocr-browser/dist/";
  const dic = await (await fetch(base + "ppocr_keys_v1.txt")).text();
  await Paddle.init({ detPath: base + "ppocr_det.onnx", recPath: base + "ppocr_rec.onnx", dic, ort, node: false, cv: window.cv });
  return engine = Paddle;
}

async function readWithPaddle(file) {
  const paddle = await load();
  const url = await new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(file); });
  const out = await paddle.ocr(url);
  return toLines(Array.isArray(out) ? out : out.src);
}
