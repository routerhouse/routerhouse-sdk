// Widget configurator: keeps one <routerhouse-swap> in sync with the form and prints the matching snippet.
(function () {
  'use strict';
  var TOKENS = {
    8453: ['ETH', 'USDC', 'WETH'], 56: ['BNB', 'USDT', 'USDC', 'WBNB'], 4663: ['ETH', 'USDG', 'WETH'],
    99901: ['HYPE', 'WHYPE'], 6714: ['gasDAI', 'DAI'], solana: ['SOL', 'DEEP', 'USDC', 'USDT'],
  };
  var ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  var form = document.getElementById('wc-form');
  var preview = document.getElementById('wc-preview');
  var code = document.getElementById('wc-code');
  var w = document.createElement('routerhouse-swap');
  preview.appendChild(w);

  function fill(sel, list, pick) {
    sel.replaceChildren();
    list.forEach(function (s) { var o = document.createElement('option'); o.textContent = s; o.value = s; if (s === pick) o.selected = true; sel.appendChild(o); });
  }
  function onChain() {
    var list = TOKENS[form.chain.value] || [];
    fill(form.sell, list, list[0]);
    fill(form.buy, list, list[1]);
    document.querySelectorAll('[data-solana]').forEach(function (x) { x.hidden = form.chain.value !== 'solana'; });
  }
  /** The Solana fields: an address wins over the list; a value that is not right is said and left out. */
  function solana() {
    var out = { buy: form.buy.value, more: [], error: '' };
    if (form.chain.value !== 'solana') return out;
    var mint = form.mint.value.trim(); var fee = form.fee.value.trim().replace(',', '.'); var wallet = form.wallet.value.trim();
    if (mint && !ADDRESS.test(mint)) out.error = 'The coin address is not a Solana address.'; else if (mint) out.buy = mint;
    if (form.lock.value) out.more.push(['lock', form.lock.value]);
    if (fee || wallet) {
      var bps = /^\d{1,2}(\.\d{1,2})?$/.test(fee) ? Math.round(Number(fee) * 100) : 0;
      if (bps < 1 || bps > 1000) out.error = 'The fee is a number from 0.01 to 10, in steps of 0.01.';
      else if (!ADDRESS.test(wallet)) out.error = 'The fee wallet is not a Solana address.';
      else out.more.push(['fee-bps', String(bps)], ['fee-recipient-solana', wallet]);
    }
    return out;
  }
  function update() {
    var sol = solana(); document.getElementById('wc-err').textContent = sol.error;
    ['lock', 'fee-bps', 'fee-recipient-solana'].forEach(function (n) { if (!sol.more.some(function (a) { return a[0] === n; })) w.removeAttribute(n); });
    var attrs = [['chain', form.chain.value], ['sell', form.sell.value], ['buy', sol.buy]].concat(sol.more, [['amount', form.amount.value.trim()], ['theme', form.theme.value], ['accent', form.accent.value], ['api-key', form['api-key'].value.trim()]]);
    var parts = [];
    attrs.forEach(function (a) {
      if (a[1]) { w.setAttribute(a[0], a[1]); if (a[0] !== 'api-key' && !(a[0] === 'accent' && a[1] === 'ember')) parts.push(a[0] + '="' + a[1] + '"'); else if (a[0] === 'api-key') parts.push('api-key="YOUR_RAILHAUS_KEY"'); }
      else w.removeAttribute(a[0]);
    });
    preview.style.background = form.theme.value === 'light' ? '#FBF5E9' : 'transparent';
    code.textContent = '<script src="https://routerhouse.xyz/w.js" defer></script>\n<routerhouse-swap ' + parts.join(' ') + '></routerhouse-swap>';
  }
  form.chain.addEventListener('change', function () { onChain(); update(); });
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  document.getElementById('wc-copy').addEventListener('click', function () {
    var b = this;
    navigator.clipboard.writeText(code.textContent).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); });
  });
  onChain();
  update();
})();
