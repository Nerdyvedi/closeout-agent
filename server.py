"""Serve the exact public demo locally, with optional live extraction.
Loopback-only; no uploads or persistence, no permissive CORS, no secrets sent to client."""
import json, os
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from llm import configured, model_name, extract
ROOT=Path(__file__).resolve().parent/"dist"
STATIC={"/":"index.html","/index.html":"index.html","/style.css":"style.css","/app.mjs":"app.mjs",
    "/engine.mjs":"engine.mjs","/extraction.mjs":"extraction.mjs","/fixtures.json":"fixtures.json","/evaluation.json":"evaluation.json"}
MIME={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".json":"application/json"}
PORT=int(os.getenv("PORT","8000"))
HOSTS={f"127.0.0.1:{PORT}",f"localhost:{PORT}"}
class Handler(BaseHTTPRequestHandler):
    def send_bytes(self, payload, content_type, status=200):
        self.send_response(status);self.send_header("Content-Type",content_type)
        self.send_header("Content-Length",str(len(payload)));self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff");self.end_headers();self.wfile.write(payload)
    def json(self,obj,status=200):self.send_bytes(json.dumps(obj).encode(),"application/json",status)
    def authorized_host(self):return self.headers.get("Host") in HOSTS
    def do_GET(self):
        if not self.authorized_host():return self.json({"error":"Invalid host"},403)
        if self.path=="/api/ai/status":return self.json({"live":configured(),"model":model_name() if configured() else None})
        if self.path in STATIC:
            file=ROOT/STATIC[self.path]
            return self.send_bytes(file.read_bytes(),MIME[file.suffix])
        return self.json({"error":"Not found"},404)
    def do_POST(self):
        if not self.authorized_host() or self.headers.get("Origin") not in {f"http://{h}" for h in HOSTS}:return self.json({"error":"Same-origin local requests only"},403)
        if self.path!="/api/ai/extract":return self.json({"error":"Not found"},404)
        try:
            if self.headers.get("Content-Type","").split(";")[0]!="application/json":raise ValueError("JSON required")
            n=int(self.headers.get("Content-Length","0"))
            if n<1 or n>160000:raise ValueError("Invalid request length")
            body=json.loads(self.rfile.read(n))
            if not isinstance(body,dict) or set(body)!={"reply","document"}:raise ValueError("Expected reply and document text")
            return self.json({"mode":"live","model":model_name(),"extraction":extract(body["reply"],body["document"])})
        except (ValueError,TypeError):return self.json({"error":"Invalid synthetic evidence request"},400)
        except RuntimeError as exc:return self.json({"error":str(exc)},503)
    def log_message(self,*args):pass
if __name__=="__main__":
    print(f"Closeout Agent — http://127.0.0.1:{PORT} (live model: {'configured' if configured() else 'disabled'})",flush=True)
    ThreadingHTTPServer(("127.0.0.1",PORT),Handler).serve_forever()
