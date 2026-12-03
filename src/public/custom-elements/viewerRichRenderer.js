/* eslint-disable */
// @ts-nocheck

console.log("[ViewerRichRenderer] Custom Element File Parsed by Browser");

class ViewerRichRenderer extends globalThis.HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.dependenciesReady = false;
    this._renderToken = null;
    this._skipRender = false;
  }

  static get observedAttributes() {
    return ['text', 'loading', 'animate', 'speed', 'stop', 'redacted', 'color'];
  }

  get visibleText() {
    if (!this.shadowRoot) return '';
    const container = this.shadowRoot.querySelector('#text-container');
    if (!container) return '';
    return (container.innerText || container.textContent || '').trim();
  }

  connectedCallback() {
    if (globalThis.marked && globalThis.DOMPurify) {
      this.dependenciesReady = true;
      this.render();
    } else {
      this.loadDependencies().then(() => {
        this.dependenciesReady = true;
        this.render();
      }).catch(err => {
        console.error("[ViewerRichRenderer] Failed to load dependencies", err);
        this.dependenciesReady = true;
        this.render();
      });
    }
  }

  attributeChangedCallback(name, oldV, newV) {
    if (this._skipRender) return;
    if (name === 'stop' && newV === 'true') {
      this.stop();
      return;
    }
    if (name === 'animate' && oldV === 'true' && newV === 'false') {
      return;
    }

    if (this.dependenciesReady) {
      this.render();
    }
  }

  async loadDependencies() {
    if (!globalThis.__aiRichRendererDepsPromise) {
      globalThis.__aiRichRendererDepsPromise = (async () => {
        // --- UMD CLOAKING: Hide Wix's module loaders temporarily ---
        const tempDefine = globalThis.define;
        const tempExports = globalThis.exports;
        const tempModule = globalThis.module;

        globalThis.define = undefined;
        globalThis.exports = undefined;
        globalThis.module = undefined;

        try {
          // Load scripts safely
          await this.loadScript('https://cdn.jsdelivr.net/npm/marked/marked.min.js', 'marked');
          await this.loadScript('https://cdn.jsdelivr.net/npm/dompurify@3.0.5/dist/purify.min.js', 'DOMPurify');
        } finally {
          // --- RESTORE: Put Wix's module loaders back exactly as they were ---
          globalThis.define = tempDefine;
          globalThis.exports = tempExports;
          globalThis.module = tempModule;
        }
      })();
    }
    await globalThis.__aiRichRendererDepsPromise;
  }

  loadScript(src, globalVarName) {
    return new Promise((resolve, reject) => {
      // 1. Is it already loaded in memory?
      if (globalThis[globalVarName]) {
        resolve();
        return;
      }

      const doc = globalThis.document;
      const existingScript = doc.querySelector(`script[src="${src}"]`);

      // 2. Is the script tag already in the DOM?
      if (existingScript) {
        if (existingScript.dataset.loaded === 'true') {
          resolve();
        } else {
          existingScript.addEventListener('load', () => {
            existingScript.dataset.loaded = 'true';
            resolve();
          });
          existingScript.addEventListener('error', reject);
        }
        return;
      }

      // 3. Create the script tag
      const s = doc.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => {
        s.dataset.loaded = 'true';
        resolve();
      };
      s.onerror = reject;
      doc.head.appendChild(s);
    });
  }

  stop() {
    if (this._renderToken) this._renderToken.stopped = true;
    this._removeCursor();

    const currentText = this.visibleText;
    if (!currentText) return;

    this.dispatchEvent(new globalThis.CustomEvent('interruption', {
      detail: { text: currentText },
      bubbles: true,
      composed: true
    }));

    const suffixHTML = "<br><i>Has interrumpido esta respuesta.</i>";
    const container = this.shadowRoot.querySelector('#text-container');
    const content = this.shadowRoot.querySelector('#content');

    if (container && content) {
      const suffixContainer = globalThis.document.createElement('span');
      container.appendChild(suffixContainer);

      const steps = this._buildRevealSteps(suffixHTML, suffixContainer);
      const newToken = { stopped: false };
      this._renderToken = newToken;

      this._runTypewriter(steps, 3, newToken, () => {
        this._onTypingComplete();
        this._skipRender = true;
        const finalText = currentText + "<br><i>Has interrumpido esta respuesta.</i>";
        this.setAttribute('text', finalText);
        this.setAttribute('animate', 'false');
        this.removeAttribute('stop');
        setTimeout(() => { this._skipRender = false; }, 50);
      });
    }
  }

  _removeCursor() {
    const cursor = this.shadowRoot?.querySelector?.('.cursor');
    if (cursor) cursor.remove();
  }

  _onTypingComplete() {
    this._removeCursor();
    this._enhanceCodeBlocks();
    this._typesetMath();
    this._skipRender = true;
    this.setAttribute('animate', 'false');
    setTimeout(() => { this._skipRender = false; }, 0);
    this.dispatchEvent(new globalThis.CustomEvent('typing-complete', { bubbles: true, composed: true }));
  }

  get _matrixHTML() {
    return `
      <div class="loader-container">
        <div class="matrix">
          <div class="dot"></div><div class="dot"></div><div class="dot"></div><div class="dot"></div>
          <div class="dot"></div><div class="dot"></div><div class="dot"></div><div class="dot"></div>
          <div class="dot"></div><div class="dot"></div><div class="dot"></div><div class="dot"></div>
          <div class="dot"></div><div class="dot"></div><div class="dot"></div><div class="dot"></div>
        </div>
      </div>`;
  }

  async render() {
    const wasJustStopped = this._renderToken?.stopped === true;
    if (this._renderToken) this._renderToken.stopped = true;

    const rawText = this.getAttribute('text') || '';
    const loading = this.getAttribute('loading') === 'true';
    const animate = this.getAttribute('animate') === 'true';

    const redactedAttr = this.getAttribute('redacted');
    const isRedacted = redactedAttr && redactedAttr !== 'false';

    const speed = Math.max(1, parseInt(this.getAttribute('speed') || '12', 10));
    const textColor = this.getAttribute('color') || 'var(--wst-color-text-body, #000)';

    // 1. DEFINE THE WIX THEME HTML
    let themeHtml = '';
    try {
      if (globalThis.wixSite) {
        themeHtml = await globalThis.wixSite.getSiteThemeHtml();
      }
    } catch (e) {
      console.warn("Could not fetch theme HTML", e);
    }

    // 2. INJECT THEME CSS VARIABLES INTO BASE STYLES
    const baseStyles = `
      ${themeHtml}
      <style>
        :host {
            display: block;
            width: 100%;
            max-width: 100%;
            min-width: 0;
            box-sizing: border-box;
        }
        #content {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            box-sizing: border-box;
            background: transparent;
            color: ${textColor};
            font: var(--wst-font-style-body, 14px/1.4 'avenir-lt-w01_35-light1475496', sans-serif);
        }

        #text-container {
            min-height: 20px;
            display: block;
            width: 100%;
            max-width: 100%;
            min-width: 0;
            overflow-wrap: break-word;
        }
        p { margin: 0; }

        a {
            display: inline-block; text-decoration: none; cursor: pointer;
            padding: 0px 6px; border-radius: 0px;
            background-color: rgba(118, 118, 118, 0.1);
            color: inherit; transition: background-color 0.2s ease;
        }
        a:hover { background-color: rgba(118, 118, 118, 0.2); }

        mjx-container[display="true"] {
            display: block;
            max-width: 100%;
            overflow-x: auto;
            overflow-y: hidden;
            margin: 10px 0;
            padding-bottom: 4px;
            -webkit-overflow-scrolling: touch;
            outline: none;
        }
        mjx-container:not([display="true"]) {
            max-width: 100%;
            overflow-x: auto;
            overflow-y: hidden;
            vertical-align: middle;
            outline: none;
        }

        /* Desktop (mouse/trackpad): hide scrollbar at rest, show native scrollbar on hover */
        @media (hover: hover) and (pointer: fine) {
            mjx-container:not(:hover) {
                scrollbar-width: none;
                -ms-overflow-style: none;
            }
            mjx-container:not(:hover)::-webkit-scrollbar {
                display: none;
            }
        }

        /* Mobile & tablet (touch): keep scrollbar invisible while still swipe-scrollable */
        @media (hover: none), (pointer: coarse) {
            mjx-container {
                scrollbar-width: none;
                -ms-overflow-style: none;
            }
            mjx-container::-webkit-scrollbar {
                display: none;
            }
        }

        .code-block-wrapper {
            position: relative;
            max-width: 100%;
            margin: 10px 0;
            border-radius: 8px;
            background: #0f0f0f08;
            box-sizing: border-box;
        }
        .code-block-actions {
            position: absolute;
            top: 8px;
            right: 8px;
            display: flex;
            align-items: center;
            gap: 4px;
            z-index: 2;
        }
        .code-action-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 28px;
            height: 28px;
            padding: 0;
            border: none;
            border-radius: 6px;
            background: transparent;
            color: inherit;
            cursor: pointer;
            opacity: 0.85;
            transition: background-color 0.15s ease, opacity 0.15s ease;
        }
        .code-action-btn:hover {
            background-color: rgba(0, 0, 0, 0.08);
            opacity: 1;
        }
        .code-action-btn:active {
            background-color: rgba(0, 0, 0, 0.14);
        }

        pre {
            max-width: 100%;
            box-sizing: border-box;
            overflow-x: auto;
            padding: 10px;
            border-radius: 8px;
            background: #0f0f0f08;
        }
        .code-block-wrapper > pre {
            margin: 0;
            padding: 36px 12px 12px 12px;
            background: transparent;
            border-radius: 8px;
        }
        code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }

        .status-anim {
           display: inline-block;
           animation: revealStatus 0.15s cubic-bezier(0.2, 0.0, 0.2, 1) forwards;
           opacity: 0; filter: blur(4px); transform: translateY(3px);
        }
        @keyframes revealStatus {
           0% { opacity: 0; filter: blur(4px); transform: translateY(3px); }
           100% { opacity: 1; filter: blur(0); transform: translateY(0); }
        }
        i { color: inherit; opacity: 0.8; }
      </style>
    `;

    if (isRedacted) {
      let contentHTML = '';
      if (redactedAttr === 'short-title') contentHTML = `<div class="redacted-bar width-40"></div>`;
      else if (redactedAttr === 'medium-text') contentHTML = `<div class="redacted-bar full-width"></div><div class="redacted-bar width-60"></div>`;
      else if (redactedAttr === 'tiny-text') contentHTML = `<div class="redacted-bar width-30"></div>`;
      else contentHTML = `<div class="redacted-bar full-width"></div><div class="redacted-bar full-width"></div><div class="redacted-bar width-80"></div>`;

      this.shadowRoot.innerHTML = `
        ${baseStyles}
        <style>
          .redacted-wrapper { display: flex; flex-direction: column; width: 100%; box-sizing: border-box; padding: 2px 0; gap: 6px; }
          .redacted-bar { background-color: #000000; border-radius: 0px; animation: redacted-pulse 1.2s infinite ease-in-out; height: 14px; }
          .full-width { width: 100%; } .width-80 { width: 80%; } .width-60 { width: 60%; } .width-40 { width: 40%; height: 18px; } .width-30 { width: 30%; }
          @keyframes redacted-pulse { 0% { opacity: 0.8; } 50% { opacity: 0.3; } 100% { opacity: 0.8; } }
        </style>
        <div id="content" class="redacted-wrapper">${contentHTML}</div>
      `;
      return;
    }

    const latexRegex = /(\${1,2})([\s\S]+?)\1|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g;
    const latexMap = {};
    let i = 0;
    const interruptRegex = /(<i>Has interrumpido esta respuesta.<\/i>)/g;
    let protectedText = rawText.replace(interruptRegex, '[[INTERRUPT_PLACEHOLDER]]');

    protectedText = protectedText.replace(latexRegex, (m) => {
      const key = `[[LATEX_BLOCK_${i++}]]`;
      // Convert raw HTML brackets to HTML entities inside LaTeX to prevent DOM breakage
      const safeMath = m.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      latexMap[key] = safeMath;
      return key;
    });

    const dirty = globalThis.marked ? globalThis.marked.parse(protectedText) : protectedText;
    let safe = globalThis.DOMPurify ? globalThis.DOMPurify.sanitize(dirty) : dirty;

    safe = safe.replace(/<a\s/g, '<a target="_blank" rel="noopener noreferrer" ');
    safe = safe.replace(/\(\s*(<a[^>]*>.*?<\/a>)\s*\)/g, '$1');

    let finalHTML = safe;
    for (const [k, v] of Object.entries(latexMap)) {
      finalHTML = finalHTML.split(k).join(v);
    }
    finalHTML = finalHTML.split('[[INTERRUPT_PLACEHOLDER]]').join('<i>Has interrumpido esta respuesta.</i>');

    if (loading) {
      this.shadowRoot.innerHTML = `
        ${baseStyles}
        <style>
          #content {
              display: flex;
              flex-direction: row;
              align-items: center;
              justify-content: flex-start;
              gap: 12px;
          }

          .loader-container {
              display: flex;
              align-items: center;
              justify-content: center;
              margin: 0;
              flex-shrink: 0;
          }
          .matrix {
              display: grid;
              grid-template-columns: repeat(4, 3px);
              grid-template-rows: repeat(4, 3px);
              gap: 2px;
          }
          .dot {
              width: 2px;
              height: 2px;
              background-color: #000;
              border-radius: 50%;
              opacity: 0.2;
              animation: matrix-pulse 1.8s infinite ease-in-out;
          }

          .dot:nth-child(1), .dot:nth-child(4), .dot:nth-child(13), .dot:nth-child(16) { visibility: hidden; }

          @keyframes matrix-pulse {
            0%, 100% { opacity: 0.2; transform: scale(1); }
            50% { opacity: 1; transform: scale(1.2); }
          }

          .dot:nth-child(1) { animation-delay: 0s; }
          .dot:nth-child(2) { animation-delay: 0.1s; }
          .dot:nth-child(3) { animation-delay: 0.2s; }
          .dot:nth-child(4) { animation-delay: 0.3s; }
          .dot:nth-child(8)  { animation-delay: 0.4s; }
          .dot:nth-child(12) { animation-delay: 0.5s; }
          .dot:nth-child(16) { animation-delay: 0.6s; }
          .dot:nth-child(15) { animation-delay: 0.7s; }
          .dot:nth-child(14) { animation-delay: 0.8s; }
          .dot:nth-child(13) { animation-delay: 0.9s; }
          .dot:nth-child(9) { animation-delay: 1.0s; }
          .dot:nth-child(5) { animation-delay: 1.1s; }
          .dot:nth-child(6) { animation-delay: 1.2s; }
          .dot:nth-child(7) { animation-delay: 1.3s; }
          .dot:nth-child(11) { animation-delay: 1.4s; }
          .dot:nth-child(10) { animation-delay: 1.5s; }
        </style>

        <div id="content">
          ${this._matrixHTML}
          <div id="text-container">
              <span class="status-anim">${finalHTML}</span>
          </div>
        </div>
      `;
      return;
    }

    if (!animate) {
      if (wasJustStopped) return;
      this.shadowRoot.innerHTML = `
        ${baseStyles}
        <div id="content">
           <div id="text-container">${finalHTML}</div>
        </div>
      `;
      this._enhanceCodeBlocks();
      this._typesetMath();
      return;
    }

    this.shadowRoot.innerHTML = `
      ${baseStyles}
      <div id="content">
        <div id="text-container"><span id="revealHost"></span></div>
      </div>
    `;

    const host = this.shadowRoot.querySelector('#revealHost');
    const steps = this._buildRevealSteps(finalHTML, host);
    const token = { stopped: false };
    this._renderToken = token;

    this._runTypewriter(steps, speed, token, () => {
      this._onTypingComplete();
    });
  }

  _enhanceCodeBlocks() {
    const container = this.shadowRoot?.querySelector?.('#text-container');
    if (!container) return;

    const doc = globalThis.document;

    const downloadSvg = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10"></circle>
        <polyline points="8 12 12 16 16 12"></polyline>
        <line x1="12" y1="8" x2="12" y2="16"></line>
      </svg>`;

    const copySvg = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
      </svg>`;

    const checkSvg = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>`;

    const extMap = {
      javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts',
      python: 'py', py: 'py', html: 'html', css: 'css',
      json: 'json', bash: 'sh', sh: 'sh', shell: 'sh',
      sql: 'sql', latex: 'tex', tex: 'tex', markdown: 'md', md: 'md',
      csv: 'csv', xml: 'xml', yaml: 'yml', yml: 'yml',
      java: 'java', cpp: 'cpp', c: 'c', csharp: 'cs',
      php: 'php', ruby: 'rb', go: 'go', rust: 'rs'
    };

    const preElements = container.querySelectorAll('pre');
    preElements.forEach((pre) => {
      if (pre.closest('.code-block-wrapper')) return;

      const wrapper = doc.createElement('div');
      wrapper.className = 'code-block-wrapper';

      const actions = doc.createElement('div');
      actions.className = 'code-block-actions';

      const getCodeText = () => {
        const codeEl = pre.querySelector('code');
        return (codeEl ? codeEl.textContent : pre.textContent) || '';
      };

      // Download button
      const downloadBtn = doc.createElement('button');
      downloadBtn.type = 'button';
      downloadBtn.className = 'code-action-btn';
      downloadBtn.title = 'Descargar';
      downloadBtn.setAttribute('aria-label', 'Descargar');
      downloadBtn.innerHTML = downloadSvg;
      downloadBtn.addEventListener('click', () => {
        const codeEl = pre.querySelector('code');
        const langMatch = codeEl?.className?.match(/language-([a-z0-9_+-]+)/i);
        const lang = langMatch ? langMatch[1].toLowerCase() : '';
        const ext = extMap[lang] || 'txt';

        const blob = new globalThis.Blob([getCodeText()], { type: 'text/plain;charset=utf-8' });
        const url = globalThis.URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url;
        a.download = `code.${ext}`;
        doc.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => globalThis.URL.revokeObjectURL(url), 1000);
      });

      // Copy button
      const copyBtn = doc.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'code-action-btn';
      copyBtn.title = 'Copiar';
      copyBtn.setAttribute('aria-label', 'Copiar');
      copyBtn.innerHTML = copySvg;
      let resetTimer = null;

      copyBtn.addEventListener('click', async () => {
        const text = getCodeText();
        let copied = false;

        try {
          if (globalThis.navigator?.clipboard?.writeText) {
            await globalThis.navigator.clipboard.writeText(text);
            copied = true;
          }
        } catch (_e) {}

        if (!copied) {
          try {
            const ta = doc.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            doc.body.appendChild(ta);
            ta.select();
            doc.execCommand('copy');
            ta.remove();
            copied = true;
          } catch (_e) {}
        }

        if (copied) {
          copyBtn.innerHTML = checkSvg;
          if (resetTimer) clearTimeout(resetTimer);
          resetTimer = setTimeout(() => {
            copyBtn.innerHTML = copySvg;
          }, 1800);
        }
      });

      actions.appendChild(downloadBtn);
      actions.appendChild(copyBtn);

      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(actions);
      wrapper.appendChild(pre);
    });
  }

  _typesetMath() {
    const content = this.shadowRoot?.querySelector?.('#content');
    if (globalThis.MathJax?.typesetPromise && content) {
      try { globalThis.MathJax.typesetPromise([content]); } catch (_e) {}
    }
  }

  _buildRevealSteps(htmlString, mountPoint) {
    const doc = globalThis.document;
    const tpl = doc.createElement('template');
    tpl.innerHTML = htmlString;
    const frag = tpl.content;
    const steps = [];

    const walk = (srcNode, dstParent) => {
      if (srcNode.nodeType === globalThis.Node.TEXT_NODE) {
        const text = srcNode.nodeValue || '';
        if (!text) return;
        const dstText = doc.createTextNode('');
        steps.push(() => dstParent.appendChild(dstText));
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          steps.push(() => { dstText.nodeValue += ch; });
        }
        return;
      }
      if (srcNode.nodeType === globalThis.Node.ELEMENT_NODE) {
        const el = srcNode.cloneNode(false);
        steps.push(() => dstParent.appendChild(el));
        for (const child of Array.from(srcNode.childNodes)) {
          walk(child, el);
        }
        return;
      }
    };

    for (const node of Array.from(frag.childNodes)) {
      walk(node, mountPoint);
    }
    return steps;
  }

  _runTypewriter(steps, charsPerFrame, token, onDone) {
    let idx = 0;
    const total = steps.length;
    const tick = () => {
      if (token.stopped) {
        this._removeCursor();
        return;
      }
      let n = charsPerFrame;
      while (n-- > 0 && idx < total) {
        try { steps[idx++](); } catch (_e) {}
      }
      if (token.stopped) {
        this._removeCursor();
        return;
      }
      if (idx < total) {
        globalThis.requestAnimationFrame(tick);
      } else {
        try { onDone?.(); } catch (_e) {}
      }
    };
    globalThis.requestAnimationFrame(tick);
  }
}

if (!globalThis.customElements.get('viewer-rich-renderer')) {
  globalThis.customElements.define('viewer-rich-renderer', ViewerRichRenderer);
}