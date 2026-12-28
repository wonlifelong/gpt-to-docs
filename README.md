# GPT-to-Docs

Export a selected ChatGPT answer to Google Docs. This prototype contains a Chrome Manifest V3 extension and an optional local MCP server.

## Project layout

- `chrome/` — Chrome Manifest V3 extension (Chrome 116+).
- `server.py` — standalone Python MCP server using stdio.
- `test_server.py` and `test_chrome.cjs` — offline unit tests.

## Chrome extension

1. Open `chrome://extensions` and enable Developer mode.
2. Choose **Load unpacked** and select this repository's `chrome/` directory.
3. Refresh ChatGPT. Each assistant answer gets two buttons:
   - **Copy & open Google Docs**: copies formatted HTML and plain text, then offers a link to open a blank Google Doc; paste with Ctrl+V / Cmd+V.
   - **Export to Google Docs**: creates a Google Doc after OAuth setup.

### Enable direct export

1. Create a Google Cloud project and enable Google Drive API.
2. Configure Google Auth Platform; add your account as a test user if the app is in Testing.
3. Add OAuth scope `https://www.googleapis.com/auth/drive.file`.
4. Create an OAuth client of type **Chrome Extension**, using the extension ID shown in `chrome://extensions`.
5. Replace `REPLACE.apps.googleusercontent.com` in a local copy of `chrome/manifest.json` with that client ID. Load that directory and keep the repository manifest as a placeholder. If the extension ID changes, register the new ID in Google Cloud.
6. Reload the extension, refresh ChatGPT, click **Export to Google Docs**, and authorize.

The extension sends only the selected answer's extracted HTML and title to Google Drive. It does not send content to a developer-operated server. Review sensitive material before exporting.

## Optional MCP server

Requires Python 3.11+. Create and activate a virtual environment first (Windows: `python -m venv .venv` then `.venv\Scripts\Activate.ps1`; macOS/Linux: `python -m venv .venv` then `source .venv/bin/activate`). Set the MCP command to the absolute path of its Python executable.

```bash
python -m pip install -r requirements.txt
```

Create a Google OAuth **Desktop app** client and save its JSON as `~/.gpt-to-docs/client.json` (Windows: `%USERPROFILE%\\.gpt-to-docs\\client.json`). Configure your MCP client with:

```json
{
  "mcpServers": {
    "gpt-to-docs": {
      "command": "python",
      "args": ["/absolute/path/to/gpt-to-docs/server.py"]
    }
  }
}
```

The MCP tool `export_answer(title, markdown)` creates a new document from content explicitly supplied by the calling client. It cannot independently read other conversations. OAuth credentials and tokens are stored in `~/.gpt-to-docs/`; keep this directory private and never commit it. On Windows use your user account permissions to restrict access. If authorization is revoked, remove the local token file and authorize again. Both modules use the limited Drive file scope; exports create new documents. The extension and server independently authorize with Google.

## Test

```bash
python -m pip install -r requirements.txt
python -m pip check
python -m unittest discover -v
node --check chrome/answer.js
node --check chrome/worker.js
node --test test_chrome.cjs
```

The JavaScript tests require Node.js 22+; both test suites mock Google Drive and use no real credentials. Tests mock Google Drive upload; they do not verify live OAuth or Google's HTML-to-Docs conversion. Formula rendering, embedded images, interactive charts, and rich citation widgets may need follow-up work.

## Status

Prototype v0.1. Direct export requires Google OAuth configuration. Verify the resulting document's formatting before relying on it.

## License

MIT — see [LICENSE](LICENSE).
