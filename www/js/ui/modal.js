import { h, $ } from '../core/dom.js';
import { icon } from './icons.js';
import { sfx } from '../core/audio.js';

const stack = [];
export const hasModal = () => stack.length > 0;

/** opts: {title, body:Node|string, buttons:[{label, cls, onClick, keepOpen}], className, dismissable=true, onClose} */
export function openModal(opts) {
  const root = $('#modals');
  const close = (result) => {
    const i = stack.indexOf(m);
    if (i < 0) return;
    stack.splice(i, 1);
    el.classList.add('closing');
    setTimeout(() => el.remove(), 180);
    opts.onClose?.(result);
  };
  const body = typeof opts.body === 'string' ? h('div', { html: opts.body }) : opts.body;
  const panel = h('div.panel' + (opts.className ? '.' + opts.className.split(' ').join('.') : ''), { role: 'dialog', 'aria-modal': 'true' },
    opts.title ? h('h2.panel-title', {}, opts.title) : null,
    opts.dismissable !== false && opts.closeButton !== false
      ? h('button.panel-x', { 'aria-label': 'Close', onclick: () => { sfx('click'); close('x'); }, html: icon('close') }) : null,
    h('div.panel-body', {}, body),
    opts.buttons?.length
      ? h('div.panel-buttons', {}, opts.buttons.map((b) => h('button.btn.' + (b.cls || 'green'), {
        onclick: async () => { sfx('click'); const keep = await b.onClick?.(); if (!b.keepOpen && keep !== false) close(b.value ?? b.label); }
      }, b.label))) : null);
  const el = h('div.modal', { onpointerdown: (e) => { if (e.target === el && opts.dismissable !== false) close('backdrop'); } }, panel);
  const m = { close, el, panel, opts };
  stack.push(m);
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  return m;
}
/** Closes the top-most dismissable modal; returns true when one was closed (used for the Android back button). */
export function closeTopModal() {
  const m = stack[stack.length - 1];
  if (!m || m.opts.dismissable === false) return !!m;
  m.close('back');
  return true;
}
export function closeAllModals() { [...stack].forEach((m) => m.close('all')); }

export function toast(msg, ms = 1700, kind = '') {
  const t = $('#toast');
  const el = h('div.toast' + (kind ? '.' + kind : ''), {}, msg);
  t.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 250); }, ms);
  while (t.children.length > 2) t.firstChild.remove();
}

export function confirmDialog(title, text, yes = 'Yes', no = 'Cancel') {
  return new Promise((resolve) => {
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    openModal({
      title, body: h('p.center', {}, text), className: 'small', onClose: () => fin(false),
      buttons: [{ label: no, cls: 'purple', onClick: () => fin(false) }, { label: yes, cls: 'pink', onClick: () => fin(true) }]
    });
  });
}
