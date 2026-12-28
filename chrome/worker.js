const MAX_CONTENT_BYTES = 5 * 1024 * 1024;
const UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";

function validateMessage(message, sender) {
  if (sender.id !== chrome.runtime.id || sender.origin !== "https://chatgpt.com" ||
      !sender.tab || message?.type !== "GPT_TO_DOCS_EXPORT") return false;
  if (typeof message.html !== "string" || !message.html.trim() ||
      new TextEncoder().encode(message.html).length > MAX_CONTENT_BYTES ||
      typeof message.name !== "string") throw new Error("Invalid export content.");
  return true;
}

async function upload(token, html, name) {
  const boundary = "gpttodocs_" + crypto.randomUUID();
  const metadata = JSON.stringify({name: name.trim().slice(0, 180) || "ChatGPT answer", mimeType: "application/vnd.google-apps.document"});
  const body = [`--${boundary}`, "Content-Type: application/json; charset=UTF-8", "", metadata, `--${boundary}`, "Content-Type: text/html; charset=UTF-8", "", html, `--${boundary}--`, ""].join("\r\n");
  return fetch(UPLOAD_URL, {
    method: "POST",
    headers: {Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}`},
    body, redirect: "error", signal: AbortSignal.timeout(25000)
  });
}

async function getToken() {
  const result = await chrome.identity.getAuthToken({interactive: true});
  const token = typeof result === "string" ? result : result?.token;
  if (!token) throw new Error("Google authorization did not return an access token.");
  return token;
}

async function createGoogleDoc({html, name}) {
  const clientId = chrome.runtime.getManifest().oauth2?.client_id;
  if (!clientId || clientId.startsWith("REPLACE")) throw new Error("请先按 README 配置 Google Chrome Extension OAuth 客户端 ID。");
  let token = await getToken();
  let response = await upload(token, html, name);
  if (response.status === 401) {
    await chrome.identity.removeCachedAuthToken({token});
    token = await getToken();
    response = await upload(token, html, name);
  }
  if (!response.ok) throw new Error(`Google Drive API error: ${response.status}`);
  const data = await response.json();
  if (typeof data.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(data.id)) {
    throw new Error("Google Drive did not return a valid document ID.");
  }
  return `https://docs.google.com/document/d/${data.id}/edit`;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  try {
    if (!validateMessage(message, sender)) return;
  } catch (error) {
    sendResponse({error: error.message});
    return;
  }
  createGoogleDoc(message).then(url => sendResponse({url})).catch(error => sendResponse({error: error.message}));
  return true;
});
