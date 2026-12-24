"""Адрес для бота или n8n: POST /ask {"question": "..."} с заголовком X-Key. Наружу уходит ответ и запрос, которым он получен.
ASK_KEY=секрет LLM_URL=... python3 serve.py"""
import hmac, json, os, sys
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
here = Path(__file__).parent; sys.path[:0] = [str(here / "core"), str(here / "eval")]
import agent


def make(llm, key, db=str(here / "data/shop.db"), today=None, port=0):
    class H(BaseHTTPRequestHandler):
        def send(self, code, body):
            raw = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(code); self.send_header("content-type", "application/json; charset=utf-8"); self.send_header("content-length", str(len(raw))); self.end_headers(); self.wfile.write(raw)

        def do_POST(self):
            size = int(self.headers.get("content-length") or 0)
            body = self.rfile.read(min(size, 5000))
            if self.path != "/ask": return self.send(404, {"error": "Есть только POST /ask"})
            if not hmac.compare_digest(self.headers.get("x-key", "").encode("latin-1", "replace"), key.encode()): return self.send(401, {"error": "Неверный ключ"})
            try: q = json.loads(body)["question"].strip()
            except (ValueError, KeyError, AttributeError, TypeError): q = ""
            if not 3 <= len(q) <= 500: return self.send(422, {"error": "Нужен question длиной от 3 до 500 знаков"})
            try: r = agent.answer(q, path=db, llm=llm, today=today or date.today().isoformat())
            except Exception as e:  # модель недоступна: человек должен узнать об этом, а не ждать
                self.log_error("модель: %s", e); return self.send(503, {"error": "Модель сейчас не отвечает, повторите позже"})
            self.send(200, {k: r[k] for k in ("kind", "text", "columns", "rows", "sql", "facts", "warning") if r.get(k) is not None})

        def log_message(self, *a): pass
    return ThreadingHTTPServer(("127.0.0.1", port), H)


if __name__ == "__main__":
    from run import TODAY, llm
    if not os.environ.get("ASK_KEY"): raise SystemExit("Задайте ASK_KEY: без ключа сервер не запускается")
    s = make(llm, os.environ["ASK_KEY"], today=TODAY, port=int(os.environ.get("PORT", 8077))); print(f"http://127.0.0.1:{s.server_port}/ask"); s.serve_forever()
