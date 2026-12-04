/* Course Compass – tiny page runtime.
   Reads the page's <template id="tpl">, fills in {{holes}}, <sc-if> and <sc-for>
   from the Component's renderVals(), and updates the page in place when the state changes. */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) {
      Object.assign(this.state, typeof patch === 'function' ? patch(this.state) : patch);
      if (this.__update) this.__update();
    }
    forceUpdate() { if (this.__update) this.__update(); }
  }
  window.DCLogic = DCLogic;

  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  const WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(scope, path) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), scope);
  }
  function fill(str, scope) {
    return str.replace(HOLE, (m, p) => { const v = lookup(scope, p); return v == null ? '' : String(v); });
  }

  function build(node, scope, out) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(fill(node.textContent, scope))); return; }
    if (node.nodeType !== 1) return;
    const tag = node.localName;
    if (tag === 'sc-for') {
      const m = WHOLE.exec(node.getAttribute('list') || '');
      const list = (m && lookup(scope, m[1])) || [];
      const as = node.getAttribute('as') || 'item';
      list.forEach((item, i) => {
        const s2 = Object.assign({}, scope, { [as]: item, $index: i });
        node.childNodes.forEach((c) => build(c, s2, out));
      });
      return;
    }
    if (tag === 'sc-if') {
      const m = WHOLE.exec(node.getAttribute('value') || '');
      if (m && lookup(scope, m[1])) node.childNodes.forEach((c) => build(c, scope, out));
      return;
    }
    const svg = node.namespaceURI === 'http://www.w3.org/2000/svg';
    const el = svg ? document.createElementNS(node.namespaceURI, tag) : document.createElement(tag);
    el.__h = {};
    for (const a of Array.from(node.attributes)) {
      const name = a.name;
      if (name.startsWith('hint-')) continue;
      const whole = WHOLE.exec(a.value);
      if (/^on[a-z]+$/i.test(name)) {
        const fn = whole ? lookup(scope, whole[1]) : null;
        if (typeof fn === 'function') el.__h[name.slice(2).toLowerCase()] = fn;
        continue;
      }
      if (name === 'disabled' || name === 'readonly') {
        const v = whole ? lookup(scope, whole[1]) : true;
        if (v === true || v === 'true') el.setAttribute(name, '');
        continue;
      }
      el.setAttribute(name, whole ? (lookup(scope, whole[1]) ?? '') : fill(a.value, scope));
    }
    const kids = node.localName === 'template' ? node.content.childNodes : node.childNodes;
    kids.forEach((c) => build(c, scope, el));
    out.appendChild(el);
  }

  function bind(el) {
    if (!el.__h) return;
    el.__bound = el.__bound || {};
    Object.keys(el.__h).forEach((type) => {
      if (el.__bound[type]) return;
      el.__bound[type] = true;
      el.addEventListener(type, (e) => { const f = el.__h && el.__h[type]; if (f) f(e); });
    });
  }
  function bindAll(root) {
    if (root.nodeType !== 1) return;
    bind(root);
    root.querySelectorAll('*').forEach(bind);
  }

  // Update the live page to match a freshly built tree, keeping elements that did not change
  // (so focus, typed text and CSS transitions survive).
  function morph(live, next) {
    const a = Array.from(live.childNodes), b = Array.from(next.childNodes);
    for (let i = 0; i < b.length; i++) {
      const n = b[i], o = a[i];
      if (!o) { live.appendChild(n); bindAll(n); continue; }
      if (o.nodeType !== n.nodeType || (o.nodeType === 1 && o.localName !== n.localName)) {
        live.replaceChild(n, o); bindAll(n); continue;
      }
      if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; continue; }
      if (o.nodeType !== 1) continue;
      for (const at of Array.from(o.attributes)) if (!n.hasAttribute(at.name)) o.removeAttribute(at.name);
      for (const at of Array.from(n.attributes)) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
      o.__h = n.__h; bind(o);
      morph(o, n);
    }
    for (let i = a.length - 1; i >= b.length; i--) live.removeChild(a[i]);
  }

  window.mountPage = function (Component) {
    const tpl = document.getElementById('tpl');
    const app = document.getElementById('app');
    const comp = new Component({});
    const render = () => {
      const frag = document.createElement('div');
      const vals = comp.renderVals();
      tpl.content.childNodes.forEach((c) => build(c, vals, frag));
      morph(app, frag);
    };
    comp.__update = render;
    render();
  };
})();
