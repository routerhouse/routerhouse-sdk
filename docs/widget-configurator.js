// Widget configurator: keeps one <routerhouse-swap> in sync with the form and prints the matching snippet.
(function () {
  'use strict';
  var TOKENS = {
    8453: ['ETH', 'USDC', 'WETH'], 56: ['BNB', 'USDT', 'USDC', 'WBNB'], 4663: ['ETH', 'USDG', 'WETH'],
    99901: ['HYPE', 'USDC', 'WHYPE'], 6714: ['gasDAI', 'DAI'],
  };
  var VERSION = '0.1.0';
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
  }
  function update() {
    var attrs = [['chain', form.chain.value], ['sell', form.sell.value], ['buy', form.buy.value], ['amount', form.amount.value.trim()], ['theme', form.theme.value], ['accent', form.accent.value], ['api-key', form['api-key'].value.trim()]];
    var parts = [];
    attrs.forEach(function (a) {
      if (a[1]) { w.setAttribute(a[0], a[1]); if (a[0] !== 'api-key' && !(a[0] === 'accent' && a[1] === 'ember')) parts.push(a[0] + '="' + a[1] + '"'); else if (a[0] === 'api-key') parts.push('api-key="YOUR_RAILHAUS_KEY"'); }
      else w.removeAttribute(a[0]);
    });
    preview.style.background = form.theme.value === 'light' ? '#FBF5E9' : 'transparent';
    code.textContent = '<script src="https://unpkg.com/@routerhouse/widget@' + VERSION + '/dist/routerhouse-widget.js"></script>\n<routerhouse-swap ' + parts.join(' ') + '></routerhouse-swap>';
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
