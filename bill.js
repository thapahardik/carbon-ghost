initNavbar();
const KEYS = ["period","currentReading","previousReading","kwh","meterMultiplier","amount","energyCharges","minimumCharges","taxes","arrears"];
const $ = id => document.getElementById(id);
const num = id => $(id).value === "" ? null : Number($(id).value);

function update() {
  const now = num("currentReading"), before = num("previousReading"), mf = num("meterMultiplier") ?? 1;
  const diff = now !== null && before !== null ? (now - before) * mf : null;
  const units = num("kwh") ?? (diff > 0 ? diff : null);
  $("co2").textContent = units > 0 ? (units * 0.041).toFixed(2) + " kg CO₂e" : "—";
  $("check").textContent = diff === null || units === null ? ""
    : Math.abs(diff - units) <= 1 ? "✓ Readings match units · मिल्यो"
    : `⚠ Readings give ${diff} units. Please check · जाँच गर्नुहोस्`;
  state.currency = "Rs ";
  state.countryLabel = "Nepal";
  state.co2Factor = 0.041;
  state.kwh = units > 0 ? units : 0;
  state.bill = num("amount") ?? 0;
  state.rate = state.kwh ? state.bill / state.kwh : 0;
  saveState();
  explain(units);
  sessionStorage.setItem("bill", JSON.stringify(Object.fromEntries(KEYS.map(k => [k, $(k).value]))));
}
const history = () => { try { return JSON.parse(localStorage.getItem("billHistory")) || []; } catch { return []; } };

// Fill empty boxes only when they can be calculated exactly from others. Never guess.
function complete(v) {
  const has = k => v[k] !== null && v[k] !== undefined && v[k] !== "";
  const mf = has("meterMultiplier") ? Number(v.meterMultiplier) : 1, made = [];
  const set = (k, x) => { v[k] = +x.toFixed(2); made.push(k); };
  const last = history()[0];
  if (!has("previousReading") && has("currentReading") && has("kwh")) set("previousReading", v.currentReading - v.kwh / mf);
  if (!has("previousReading") && last && has("currentReading") && +v.currentReading > +last.currentReading) set("previousReading", +last.currentReading);
  if (!has("currentReading") && has("previousReading") && has("kwh")) set("currentReading", +v.previousReading + v.kwh / mf);
  if (!has("kwh") && has("currentReading") && has("previousReading") && +v.currentReading > +v.previousReading) set("kwh", (v.currentReading - v.previousReading) * mf);
  if (!has("amount") && ["energyCharges","minimumCharges","taxes","arrears"].every(has)) set("amount", +v.energyCharges + +v.minimumCharges + +v.taxes + +v.arrears);
  return made;
}
const fill = v => { const made = complete(v); KEYS.forEach(k => $(k).value = v[k] ?? ""); update(); return made; };

// Brighten the paper and darken the print, removing shadows.
async function enhance(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1400 / bmp.width);
  const c = document.createElement("canvas"), small = document.createElement("canvas"), bg = document.createElement("canvas");
  c.width = bg.width = Math.round(bmp.width * k); c.height = bg.height = Math.round(bmp.height * k);
  small.width = Math.ceil(c.width / 24); small.height = Math.ceil(c.height / 24);
  const x = c.getContext("2d"), y = bg.getContext("2d");
  x.drawImage(bmp, 0, 0, c.width, c.height);
  small.getContext("2d").drawImage(c, 0, 0, small.width, small.height);
  y.drawImage(small, 0, 0, c.width, c.height);
  const img = x.getImageData(0, 0, c.width, c.height), d = img.data, b = y.getImageData(0, 0, c.width, c.height).data;
  const gray = (p, i) => 0.299 * p[i] + 0.587 * p[i+1] + 0.114 * p[i+2];
  for (let i = 0; i < d.length; i += 4) {
    const v = 255 * Math.pow(Math.min(1, gray(d, i) / Math.max(1, gray(b, i))), 2.5);
    d[i] = d[i+1] = d[i+2] = v;
  }
  x.putImageData(img, 0, 0);
  return c;
}

async function scan(file) {
  fill({});
  let bright = file;
  try { bright = await enhance(file); $("preview").src = bright.toDataURL(); }
  catch { $("preview").src = URL.createObjectURL(file); }
  $("notice").textContent = "Reading your bill… पढ्दै छ";
  try {
    const data = await new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result.split(",")[1]); r.readAsDataURL(file); });
    const res = await fetch("/api/read", { method: "POST", body: JSON.stringify({ type: file.type, data }) });
    if (!res.ok) throw new Error("AI reader unavailable");
    fill(await res.json());
  } catch {
    try {
      let values = {};
      try { values = extractBillValues(await readWithPaddle(file)); }
      catch (error) { console.warn("PaddleOCR failed:", error.message); }
      if (!values.kwh && !values.currentReading) {
        const worker = await Tesseract.createWorker("eng");
        const { data } = await worker.recognize(bright);
        await worker.terminate();
        values = extractBillValues(data.text, data.lines);
      }
      fill(values);
    } catch {
      $("notice").textContent = "Could not scan. Please type the values from your bill.";
      return;
    }
  }
  const made = complete(Object.fromEntries(KEYS.map(k => [k, $(k).value])));
  if (made.length) fill(Object.fromEntries(KEYS.map(k => [k, $(k).value])));
  const missing = ["currentReading","previousReading","kwh","amount"].filter(k => $(k).value === "").length;
  $("notice").textContent = missing ? `Please type the ${missing} empty main box(es) from your bill.` : "Done. Please check every box against your bill.";
}

$("file").onchange = e => { const f = e.target.files[0]; if (f) { $("preview").src = URL.createObjectURL(f); $("notice").textContent = "Now press Scan bill."; } };
$("scan").onclick = () => { const f = $("file").files[0]; if (f) scan(f); else $("notice").textContent = "Choose a photo first."; };
$("sample").onclick = () => {
  fill({ period: "Mangsir 2083", currentReading: 10531, previousReading: 10368, kwh: 163, meterMultiplier: 1, amount: 1562.40, energyCharges: 1378.50, minimumCharges: 125, taxes: 59.92, arrears: -1.03 });
  $("notice").textContent = "Example values entered (not scanned).";
};
KEYS.forEach(k => $(k).addEventListener("input", update));
$("next").onclick = e => { if (!$("co2").textContent.includes("kg")) { e.preventDefault(); $("notice").textContent = "Enter your units first · पहिले युनिट लेख्नुहोस्"; return; }
  const values = Object.fromEntries(KEYS.map(k => [k, $(k).value]));
  values.kwh = state.kwh;
  remember(values);
  fetch("/api/save", { method: "POST", body: JSON.stringify(values), keepalive: true }).catch(() => {});
};

function explain(units) {
  const amount = num("amount"), last = history().find(r => r.currentReading !== $("currentReading").value);
  const parts = [];
  if (units > 0) parts.push(`About ${(units / 30).toFixed(1)} units a day (assuming 30 days).`);
  if (units > 0 && amount > 0) parts.push(`Average Rs ${(amount / units).toFixed(2)} per unit, including all charges.`);
  if (units > 0 && last) parts.push(`${units > last.kwh ? "Up" : "Down"} ${Math.abs(units - last.kwh)} units from your previous saved bill.`);
  $("info").textContent = parts.join(" ");
}
function showHistory() {
  $("history").replaceChildren(...history().map(r => {
    const li = document.createElement("li");
    li.textContent = `${r.period || "Bill"}: ${r.kwh} units, ${(r.kwh * 0.041).toFixed(2)} kg CO₂e`;
    return li;
  }));
}
function remember(values) {
  const rows = history().filter(r => r.currentReading !== values.currentReading);
  try { localStorage.setItem("billHistory", JSON.stringify([values, ...rows].slice(0, 24))); } catch {}
}
$("clear").onclick = () => { localStorage.removeItem("billHistory"); showHistory(); };
showHistory();
const saved = sessionStorage.getItem("bill");
if (saved) fill(JSON.parse(saved));
