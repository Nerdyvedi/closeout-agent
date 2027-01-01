"""Local demo server. Binds to loopback only. No outbound requests except explicit AI analysis."""
import json, os
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from engine import assess
from fixtures import fixtures, DEMO_REPLY, DEMO_ATTACHMENT
from interpret import interpret

ROOT=Path(__file__).parent
CASES={f["case"]["case_id"]:f["case"] for f in fixtures()}

class Handler(BaseHTTPRequestHandler):
    def send_json(self, data, status=200):
        payload=json.dumps(data).encode()
        self.send_response(status); self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(payload))); self.send_header("Cache-Control","no-store")
        self.end_headers(); self.wfile.write(payload)
    def do_GET(self):
        if self.path=="/":
            payload=(ROOT/"index.html").read_bytes()
            self.send_response(200); self.send_header("Content-Type","text/html; charset=utf-8")
            self.send_header("Content-Length",str(len(payload))); self.end_headers(); self.wfile.write(payload)
        elif self.path=="/api/cases":
            self.send_json({"cases":list(CASES.values()),"evaluation":json.loads((ROOT/"evaluation.json").read_text()),
                "demo_reply":DEMO_REPLY,"demo_attachment":DEMO_ATTACHMENT,
                "live_ai_enabled":bool(os.getenv("OPENAI_API_KEY") and os.getenv("OPENAI_MODEL"))})
        else: self.send_json({"error":"Not found"},404)
    def do_POST(self):
        try:
            if self.headers.get("Content-Type","").split(";")[0]!="application/json":
                raise ValueError("JSON required")
            n=int(self.headers.get("Content-Length","0"))
            if n<1 or n>100000: raise ValueError("Request is empty or too large")
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict): raise ValueError("JSON object required")
            case=CASES.get(data.get("case_id"))
            if not case: raise ValueError("Unknown synthetic case")
            if self.path=="/api/assess":
                csv_text=data.get("attachment","")
                if not isinstance(csv_text,str): raise ValueError("Attachment must be CSV text")
                additions=[{"id":"Reply-attachment.csv","csv":csv_text}] if csv_text.strip() else []
                self.send_json(assess(case,additions))
            elif self.path=="/api/interpret":
                reply=data.get("reply","")
                if not isinstance(reply,str) or not reply.strip() or len(reply)>5000:
                    raise ValueError("Synthetic email must be 1–5000 characters")
                self.send_json(interpret(reply))
            else: self.send_json({"error":"Not found"},404)
        except (ValueError,TypeError) as e: self.send_json({"error":str(e)},400)
        except RuntimeError as e: self.send_json({"error":str(e)},503)
    def log_message(self, format, *args): pass

if __name__=="__main__":
    port=int(os.getenv("PORT","8000"))
    print(f"Closeout Agent — http://127.0.0.1:{port}",flush=True)
    ThreadingHTTPServer(("127.0.0.1",port),Handler).serve_forever()
