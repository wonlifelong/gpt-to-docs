(() => {
  const allowed = new Set(["H1","H2","H3","H4","H5","H6","P","BR","UL","OL","LI","TABLE","THEAD","TBODY","TR","TH","TD","STRONG","B","I","EM","BLOCKQUOTE","PRE","CODE","A","HR","S","DIV","SUP","SUB"]);
  function extract(article) {
    const root = document.createElement("div");
    const blocks = [...article.querySelectorAll(".markdown")];
    for (const block of (blocks.length ? blocks : [article])) root.append(block.cloneNode(true));
    root.querySelectorAll("button,script,style,svg,iframe,object,input,textarea,[hidden],[aria-hidden='true'],.gpt-to-docs-actions").forEach(n=>n.remove());
    root.querySelectorAll("pre").forEach(pre=>{const code=pre.querySelector("code"); if(code) pre.textContent=code.textContent;});
    for (const el of [...root.querySelectorAll("*")].reverse()) {
      if (!allowed.has(el.tagName)) { el.replaceWith(...el.childNodes); continue; }
      const href = el.tagName === "A" ? el.href : null;
      [...el.attributes].forEach(a=>el.removeAttribute(a.name));
      if (href && /^https?:\/\//i.test(href)) el.setAttribute("href", href);
      if (["TD","TH"].includes(el.tagName)) el.setAttribute("style","border:1px solid #aaa;padding:5px");
      if (el.tagName === "PRE") el.setAttribute("style","font-family:monospace;white-space:pre-wrap");
    }
    const textRoot = root.cloneNode(true); textRoot.querySelectorAll("br").forEach(el => el.replaceWith("\n")); textRoot.querySelectorAll("p,div,h1,h2,h3,h4,h5,h6,li,tr,pre,blockquote").forEach(el => el.append("\n")); const text = textRoot.textContent.trim();
    if (!text) throw new Error("没有找到可导出的回答文字。");
    const title = (root.querySelector("h1,h2,h3")?.textContent || "").trim().slice(0,90) || "ChatGPT answer";
    return {html:`<!doctype html><html><head><meta charset="utf-8"></head><body>${root.innerHTML}</body></html>`, text, name:title};
  }
  function addButtons() {
    document.querySelectorAll('[data-message-author-role="assistant"]').forEach(article=>{
      if (article.querySelector(":scope > .gpt-to-docs-actions") || !article.textContent.trim()) return;
      const bar=document.createElement("div"); bar.className="gpt-to-docs-actions"; bar.style.cssText="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0";
      const status=document.createElement("span"); status.style.fontSize="12px";
      const makeButton=(label,primary,handler)=>{const b=document.createElement("button"); b.type="button"; b.textContent=label; b.style.cssText=`border:1px solid #9998;border-radius:18px;padding:6px 12px;cursor:pointer;font:inherit;font-size:12px;${primary?"background:#176b5b;color:white;border-color:#176b5b":"background:transparent"}`; b.addEventListener("click",handler); return b;};
      const direct=makeButton("Export to Google Docs",true,async()=>{direct.disabled=true; status.textContent="正在导出…"; try{const data=extract(article); const r=await chrome.runtime.sendMessage({type:"GPT_TO_DOCS_EXPORT",html:data.html,name:data.name}); if(r?.error) throw new Error(r.error); const a=document.createElement("a"); a.href=r.url; a.target="_blank"; a.rel="noopener noreferrer"; a.textContent="打开 Google 文档 ↗"; status.replaceChildren(a);}catch(e){status.textContent=e.message||String(e);}finally{direct.disabled=false;}});
      const copy=makeButton("Copy & open Google Docs",false,async()=>{copy.disabled=true; try{const d=extract(article); await navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([d.html],{type:"text/html"}),"text/plain":new Blob([d.text],{type:"text/plain"})})]); const link=document.createElement("a"); link.href="https://docs.google.com/document/create"; link.target="_blank"; link.rel="noopener noreferrer"; link.textContent="打开新文档"; status.replaceChildren("已复制格式化内容；",link," 后按 Ctrl+V / Cmd+V。");}catch(e){status.textContent=e.message||String(e);}finally{copy.disabled=false;}});
      bar.append(direct,copy,status); article.append(bar);
    });
  }
  let pending=false; new MutationObserver(()=>{if(pending)return; pending=true; setTimeout(()=>{pending=false;addButtons();},250);}).observe(document.documentElement,{childList:true,subtree:true}); addButtons();
})();
