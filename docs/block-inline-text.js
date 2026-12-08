/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-07
 * @description Browser selection and inline formatting for text blocks in the playground.
 */
const models = new WeakMap();

export function renderInlineText({ model, tag, label, placeholder, preview }) {
  const field = document.createElement(preview ? tag : 'div');
  field.className = 'block-text';
  field.append(model.content?.cloneNode(true) ?? model.text);
  if (preview) return field;

  field.contentEditable = 'true';
  field.dataset.placeholder = placeholder;
  field.toggleAttribute('data-empty', !model.text);
  field.setAttribute('role', 'textbox');
  field.setAttribute('aria-label', label);
  field.setAttribute('aria-multiline', 'true');
  models.set(field, model);
  field.addEventListener('input', () => saveInlineText(field));
  field.addEventListener('drop', event => event.preventDefault());
  field.addEventListener('paste', event => {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain');
    const range = inlineSelection(field);
    if (!text || !range) return;
    range.deleteContents();
    const inserted = document.createTextNode(text);
    range.insertNode(inserted);
    range.setStartAfter(inserted);
    range.collapse(true);
    restoreInlineSelection(range);
    saveInlineText(field);
  });
  return field;
}

function saveInlineText(field) {
  const model = models.get(field);
  const range = document.createRange();
  range.selectNodeContents(field);
  model.text = field.textContent;
  model.content = model.text ? range.cloneContents() : undefined;
  field.toggleAttribute('data-empty', !model.text);
}

export function inlineSelection(field) {
  const selection = getSelection();
  if (!selection.rangeCount || !field.contains(selection.anchorNode) || !field.contains(selection.focusNode)) return null;
  return selection.getRangeAt(0);
}

export function restoreInlineSelection(range) {
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

export function inlineOffset(field, selection = inlineSelection(field)) {
  if (!selection) return field.textContent.length;
  const range = document.createRange();
  range.selectNodeContents(field);
  range.setEnd(selection.endContainer, selection.endOffset);
  return range.toString().length;
}

export function focusInlineText(field, offset = field.textContent.length) {
  field.focus({ preventScroll: true });
  const range = document.createRange();
  range.selectNodeContents(field);
  range.collapse(false);
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (offset <= text.length) {
      range.setStart(text, offset);
      range.collapse(true);
      break;
    }
    offset -= text.length;
  }
  restoreInlineSelection(range);
}

export function splitInlineText(field) {
  const selection = inlineSelection(field);
  const range = document.createRange();
  range.selectNodeContents(field);
  if (selection) range.setStart(selection.endContainer, selection.endOffset);
  else range.collapse(false);
  const content = range.extractContents();
  saveInlineText(field);
  return { text: content.textContent, content };
}

export function appendInlineText(field, source) {
  field.append(source.content?.cloneNode(true) ?? source.text);
  saveInlineText(field);
}

export function toggleInlineFormat(field, format) {
  const selection = inlineSelection(field);
  const caret = selection?.collapsed && field.textContent ? inlineOffset(field, selection) : null;
  if (caret !== null) {
    const fullBlock = document.createRange();
    fullBlock.selectNodeContents(field);
    restoreInlineSelection(fullBlock);
  }
  // The browser command updates the editable range and its native typing state together.
  document.execCommand(format);
  saveInlineText(field);
  if (caret !== null) focusInlineText(field, caret);
}
