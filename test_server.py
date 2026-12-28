import unittest
from unittest.mock import MagicMock, patch
import server

class ExportTests(unittest.TestCase):
    @patch("server.google_session")
    def test_upload_and_link(self, google_session):
        session=MagicMock(); google_session.return_value.__enter__.return_value=session
        response=MagicMock(); response.status_code=200; response.json.return_value={"id":"test-document-id"}; session.post.return_value=response
        url=server.export_answer("Test title","# Hello\n\n| A | B |\n|---|---|\n| 1 | 2 |")
        self.assertEqual(url,"https://docs.google.com/document/d/test-document-id/edit")
        payload=session.post.call_args.kwargs["data"].decode()
        self.assertIn("<table>",payload); self.assertIn("<h1>Hello</h1>",payload); response.raise_for_status.assert_called_once()
    @patch("server.google_session")
    def test_escapes_html_and_rejects_invalid_id(self, google_session):
        session = google_session.return_value.__enter__.return_value
        response = session.post.return_value
        response.status_code = 200
        response.json.return_value = {"id": "../invalid"}
        with self.assertRaises(RuntimeError):
            server.export_answer("Example", "<script>alert(1)</script>")
        payload = session.post.call_args.kwargs["data"].decode()
        self.assertNotIn("<script>", payload)
        self.assertIn("&lt;script&gt;", payload)
        self.assertFalse(session.post.call_args.kwargs["allow_redirects"])

    @patch("server.google_session")
    def test_rejects_oversized_input_before_auth(self, google_session):
        with self.assertRaises(ValueError):
            server.export_answer("Example", "a" * (server.MAX_CONTENT_BYTES + 1))
        google_session.assert_not_called()

    def test_rejects_empty(self):
        with self.assertRaises(ValueError): server.export_answer(" ","text")
        with self.assertRaises(ValueError): server.export_answer("title"," ")

if __name__=="__main__": unittest.main()
