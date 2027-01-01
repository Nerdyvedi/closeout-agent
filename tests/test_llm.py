import io,json,os,unittest
from unittest.mock import patch
from llm import extract, FIELDS
REPLY="September report attached."
DOC="Contract ID: SYN-042"
RAW={"intent":"reports_attached","reply_quote":REPLY,"rows":[{"excerpt":DOC,"fields":{f:{"raw":"SYN-042","quote":DOC} if f=="contract_id" else {"raw":None,"quote":None} for f in FIELDS}}],"warnings":[]}
def response(out=RAW,status="completed"):
    return io.BytesIO(json.dumps({"status":status,"output":[{"type":"message","content":[{"type":"output_text","text":json.dumps(out)}]}]}).encode())
class TestLLM(unittest.TestCase):
    @patch.dict(os.environ,{"OPENAI_API_KEY":"test-only","OPENAI_MODEL":"test-model"},clear=True)
    def test_structured_request_and_exact_source(self):
        def mock(req,timeout):
            body=json.loads(req.data)
            self.assertEqual(req.full_url,"https://api.openai.com/v1/responses")
            self.assertFalse(body["store"]);self.assertEqual(body["model"],"test-model")
            self.assertTrue(body["text"]["format"]["strict"])
            self.assertNotIn("tools",body)
            return response()
        self.assertEqual(extract(REPLY,DOC,mock),RAW)
    @patch.dict(os.environ,{"OPENAI_API_KEY":"test-only"},clear=True)
    def test_invented_excerpt_rejected(self):
        output=json.loads(json.dumps(RAW));output["rows"][0]["excerpt"]="invented"
        with self.assertRaises(RuntimeError):extract(REPLY,DOC,lambda *a,**k:response(output))
    @patch.dict(os.environ,{"OPENAI_API_KEY":"test-only"},clear=True)
    def test_incomplete_response_rejected(self):
        with self.assertRaises(RuntimeError):extract(REPLY,DOC,lambda *a,**k:response(status="incomplete"))
    @patch.dict(os.environ,{"OPENAI_API_KEY":"test-only"},clear=True)
    def test_refusal_rejected(self):
        refusal={"status":"completed","output":[{"type":"message","content":[{"type":"refusal","refusal":"declined"}]}]}
        with self.assertRaises(RuntimeError):extract(REPLY,DOC,lambda *a,**k:io.BytesIO(json.dumps(refusal).encode()))
    @patch.dict(os.environ,{},clear=True)
    def test_without_key_does_not_call_provider(self):
        with self.assertRaises(RuntimeError):extract(REPLY,DOC,lambda *a,**k:self.fail("Unexpected network call"))
if __name__=="__main__":unittest.main()
