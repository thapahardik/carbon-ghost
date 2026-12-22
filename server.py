"""AI bill reader. Set ANTHROPIC_API_KEY, run: python3 server.py, open http://localhost:8000"""
import json, os, time, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

ROOT = Path(__file__).parent
FACTOR = 0.041  # Nepal, kg CO2e per kWh
FIELDS = ["period", "previousReading", "currentReading", "meterMultiplier", "kwh", "amount"]
PROMPT = ("Read this electricity bill. Reply with JSON only, keys: " + ", ".join(FIELDS) +
          ". kwh is units consumed, amount is the final bill amount. Numbers as numbers. "
          "Use null for anything you cannot read clearly. Never guess. No personal details.")

def ask_ai(media_type, data):
    body = {"model": "claude-sonnet-5-6", "max_tokens": 2000, "messages": [{"role": "user", "content": [
        {"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}},
        {"type": "text", "text": PROMPT}]}]}
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", json.dumps(body).encode(), {
        "content-type": "application/json", "anthropic-version": "2023-06-01",
        "x-api-key": os.environ["ANTHROPIC_API_KEY"]})
    with urllib.request.urlopen(req, timeout=60) as res:
        text = "".join(b.get("text", "") for b in json.load(res)["content"])
    return json.loads(text[text.index("{"):text.rindex("}") + 1])

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def do_POST(self):
        try:
            if self.path != "/api/read":
                raise ValueError("Unknown address")
            sent = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            values = ask_ai(sent["type"], sent["data"])
            values = {k: values.get(k) for k in FIELDS}
            units = values["kwh"]
            values["co2Kg"] = round(units * FACTOR, 3) if isinstance(units, (int, float)) else None
            (ROOT / "bills").mkdir(exist_ok=True)
            (ROOT / "bills" / f"bill-{time.time_ns()}.json").write_text(json.dumps(values, indent=2))
            status, reply = 200, values
        except Exception as err:
            status, reply = 500, {"error": f"{type(err).__name__}: {err}"}
        out = json.dumps(reply).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(out)

if __name__ == "__main__":
    print("Open http://localhost:8000")
    ThreadingHTTPServer(("127.0.0.1", 8000), Handler).serve_forever()
