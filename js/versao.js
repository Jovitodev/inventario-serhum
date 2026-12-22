// Registra o service worker e avisa quando o site ganhou uma versão nova.
// O mesmo arquivo é usado no Estoque, no Serhum Apps e no Inventário.
(() => {
  if (!('serviceWorker' in navigator)) return;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if ((location.protocol !== 'https:' && !local) || (local && new URLSearchParams(location.search).has('demo'))) return;
  const sw = navigator.serviceWorker;
  let tinha = !!sw.controller, caixa;

  function avisar() {
    if (caixa) return;
    caixa = document.createElement('div');
    caixa.setAttribute('role', 'status');
    caixa.style.cssText = 'position:fixed;z-index:2147483000;left:50%;top:calc(env(safe-area-inset-top, 0px) + 12px);transform:translateX(-50%);display:flex;align-items:center;gap:12px;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:10px 10px 10px 18px;border-radius:999px;background:#0b2b29;color:#fff;font-family:inherit;font-weight:600;font-size:15px;line-height:1.3;box-shadow:0 12px 32px -8px #000a,0 0 0 1px #ffffff26';
    const texto = Object.assign(document.createElement('span'), { textContent: 'Nova versão disponível' });
    const botao = (rotulo, estilo, acao) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: rotulo, onclick: acao }); b.style.cssText = 'border:0;border-radius:999px;font:inherit;cursor:pointer;min-height:38px;' + estilo; return b; };
    const fechar = botao('✕', 'background:transparent;color:#ffffffb3;padding:0 10px', () => { caixa.remove(); });
    fechar.setAttribute('aria-label', 'Fechar aviso');
    caixa.append(texto, botao('Atualizar', 'background:#2fb8a3;color:#06201d;padding:0 18px', () => location.reload()), fechar);
    document.body.append(caixa);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) caixa.animate([{ opacity: 0, transform: 'translate(-50%, -24px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
  }

  // Um service worker novo assumiu a página: os arquivos mudaram desde que ela foi aberta.
  sw.addEventListener('controllerchange', () => { if (tinha) avisar(); tinha = true; });
  sw.register('sw.js').then(reg => {
    const conferir = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); }); // ao voltar para o aplicativo
    setInterval(conferir, 15 * 60 * 1000);
  }).catch(e => console.warn('Service worker:', e.message));
})();
