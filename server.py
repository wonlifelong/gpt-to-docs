import json
import os
import re
import uuid
from pathlib import Path

import mistune
from google.auth.transport.requests import AuthorizedSession
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from mcp.server.fastmcp import FastMCP

APP_DIR = Path.home() / ".gpt-to-docs"
CLIENT_FILE = APP_DIR / "client.json"
TOKEN_FILE = APP_DIR / "token.json"
SCOPES = ["https://www.googleapis.com/auth/drive.file"]
UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id"
MAX_CONTENT_BYTES = 5 * 1024 * 1024
mcp = FastMCP("gpt-to-docs")


def google_session():
    APP_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    if TOKEN_FILE.exists():
        creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    else:
        if not CLIENT_FILE.is_file():
            raise FileNotFoundError("Google OAuth Desktop client JSON not found in ~/.gpt-to-docs/")
        flow = InstalledAppFlow.from_client_secrets_file(str(CLIENT_FILE), SCOPES)
        creds = flow.run_local_server(
            port=0, open_browser=True, authorization_prompt_message=None,
            success_message="Authorization complete. You may close this window.",
            timeout_seconds=180,
        )
        fd = os.open(TOKEN_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as token_file:
            token_file.write(creds.to_json())
    return AuthorizedSession(creds)


@mcp.tool()
def export_answer(title: str, markdown: str) -> str:
    """Create a new Google Doc from Markdown explicitly supplied by the caller."""
    if not title.strip() or not markdown.strip():
        raise ValueError("title and markdown must not be empty")
    if len(markdown.encode("utf-8")) > MAX_CONTENT_BYTES:
        raise ValueError("Markdown exceeds the 5 MiB limit")
    html = mistune.create_markdown(escape=True, plugins=["table"])(markdown)
    boundary = "gpttodocs_" + uuid.uuid4().hex
    metadata = json.dumps({"name": title.strip()[:180], "mimeType": "application/vnd.google-apps.document"})
    body = "\r\n".join([
        f"--{boundary}", "Content-Type: application/json; charset=UTF-8", "", metadata,
        f"--{boundary}", "Content-Type: text/html; charset=UTF-8", "", html,
        f"--{boundary}--", "",
    ])
    with google_session() as session:
        response = session.post(
            UPLOAD_URL, data=body.encode("utf-8"),
            headers={"Content-Type": f"multipart/related; boundary={boundary}"},
            timeout=45, allow_redirects=False,
        )
        response.raise_for_status()
        if response.status_code != 200 and response.status_code != 201:
            raise RuntimeError("Google Drive returned an unexpected response")
        doc_id = response.json().get("id")
    if not isinstance(doc_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", doc_id):
        raise RuntimeError("Google Drive did not return a valid document ID.")
    return f"https://docs.google.com/document/d/{doc_id}/edit"


if __name__ == "__main__":
    mcp.run(transport="stdio")
