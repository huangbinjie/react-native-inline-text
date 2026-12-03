const source = document.querySelector('#source');
const preview = document.querySelector('#preview');
const payload = document.querySelector('#payload');
const selectionLabel = document.querySelector('#selection');
const widthControl = document.querySelector('#preview-width');
const widthValue = document.querySelector('#width-value');
const formatButtons = [...document.querySelectorAll('[data-format]')];
const fontSize = document.querySelector('#font-size');
const ink = document.querySelector('#ink');
const highlight = '#F6D982';
const initialText = source.value;

let text = initialText;
let marks = [];
let typing;
let beforeEdit;

function reset() {
  text = source.value = initialText;
  marks = Array(text.length).fill({});
  const firstLine = text.indexOf('\n');
  const phrase = 'the color follow the words when the preview wraps';
  const highlighted = text.indexOf(phrase);
  marks.fill({ bold: true, fontSize: 24 }, 0, firstLine);
  marks.fill({ backgroundColor: highlight, color: '#633710' }, highlighted, highlighted + phrase.length);
  marks[text.indexOf('x2') + 1] = { superscript: true };
  marks[text.indexOf('H2O') + 1] = { subscript: true };
  typing = beforeEdit = undefined;
  source.setSelectionRange(0, firstLine);
  ink.value = '#b63f29';
  ink.parentElement.style.setProperty('--swatch', ink.value);
  widthControl.value = '100';
  updateWidth();
  render();
}

function caretStyle(offset) {
  return typing?.offset === offset ? typing.style : (marks[offset - 1] ?? marks[offset] ?? {});
}

function selectedStyles() {
  const { selectionStart: start, selectionEnd: end } = source;
  return start === end ? [caretStyle(start)] : marks.slice(start, end);
}

function updateToolbar() {
  const { selectionStart: start, selectionEnd: end } = source;
  selectionLabel.textContent = start === end ? `Caret ${start}` : `Selection ${start}–${end}`;
  const selected = selectedStyles();
  for (const button of formatButtons) {
    const key = button.dataset.format;
    const all = selected.every(style => Boolean(style[key]));
    const some = selected.some(style => Boolean(style[key]));
    button.setAttribute('aria-pressed', all ? 'true' : some ? 'mixed' : 'false');
  }
  const size = selected[0]?.fontSize;
  fontSize.value = size && selected.every(style => style.fontSize === size) ? String(size) : '';
}

function applyStyle(patch) {
  const { selectionStart: start, selectionEnd: end } = source;
  const apply = style => Object.fromEntries(
    Object.entries({ ...style, ...patch }).filter(([, value]) => value != null),
  );
  if (start === end) {
    typing = { offset: start, style: apply(caretStyle(start)) };
  } else {
    typing = undefined;
    for (let offset = start; offset < end; offset++) {
      marks[offset] = apply(marks[offset]);
    }
  }
  render();
}

function render() {
  const fragment = document.createDocumentFragment();
  const styles = [];
  for (let start = 0; start < text.length;) {
    const style = marks[start];
    const encoded = JSON.stringify(style);
    let end = start + 1;
    while (end < text.length && JSON.stringify(marks[end]) === encoded) end++;
    const value = text.slice(start, end);
    if (encoded === '{}') {
      fragment.append(value);
    } else {
      styles.push({ range: { start, end }, style });
      const span = document.createElement('span');
      span.textContent = value;
      span.style.color = style.color ?? '';
      span.style.backgroundColor = style.backgroundColor ?? '';
      span.style.fontSize = style.fontSize ? `${style.fontSize}px` : '';
      span.style.fontWeight = style.bold ? '700' : '';
      span.style.fontStyle = style.italic ? 'italic' : '';
      span.style.textDecorationLine = [
        style.underline && 'underline',
        style.strikethrough && 'line-through',
      ].filter(Boolean).join(' ');
      if (style.superscript || style.subscript) {
        const script = document.createElement(style.superscript ? 'sup' : 'sub');
        script.append(span);
        fragment.append(script);
      } else {
        fragment.append(span);
      }
    }
    start = end;
  }
  preview.replaceChildren(fragment);
  payload.textContent = JSON.stringify({ text, styles }, null, 2);
  updateToolbar();
}

function editRange(next) {
  if (beforeEdit) {
    let { start, end, kind } = beforeEdit;
    const removed = text.length - next.length;
    if (start === end && removed > 0) {
      if (kind === 'deleteContentBackward') start = Math.max(0, start - removed);
      if (kind === 'deleteContentForward') end = Math.min(text.length, end + removed);
    }
    const tail = text.length - end;
    if (next.length >= start + tail &&
        next.startsWith(text.slice(0, start)) && next.endsWith(text.slice(end))) {
      return { start, end, inserted: next.length - start - tail };
    }
  }

  let start = 0;
  while (start < text.length && start < next.length && text[start] === next[start]) start++;
  let end = text.length;
  let nextEnd = next.length;
  while (end > start && nextEnd > start && text[end - 1] === next[nextEnd - 1]) {
    end--;
    nextEnd--;
  }
  return { start, end, inserted: nextEnd - start };
}

source.addEventListener('beforeinput', event => {
  beforeEdit = { start: source.selectionStart, end: source.selectionEnd, kind: event.inputType };
});
source.addEventListener('input', () => {
  const next = source.value;
  const { start, end, inserted } = editRange(next);
  const style = caretStyle(start);
  marks.splice(start, end - start, ...Array(inserted).fill(style));
  typing = typing?.offset === start && inserted > 0
    ? { offset: source.selectionStart, style }
    : undefined;
  beforeEdit = undefined;
  text = next;
  render();
});
source.addEventListener('select', updateToolbar);
source.addEventListener('keyup', updateToolbar);
source.addEventListener('click', updateToolbar);

for (const button of formatButtons) {
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    const key = button.dataset.format;
    const enabled = !selectedStyles().every(style => Boolean(style[key]));
    const patch = { [key]: enabled };
    if (key === 'backgroundColor') patch[key] = enabled ? highlight : undefined;
    if (enabled && key === 'superscript') patch.subscript = false;
    if (enabled && key === 'subscript') patch.superscript = false;
    applyStyle(patch);
  });
}
fontSize.addEventListener('change', () => {
  applyStyle({ fontSize: fontSize.value ? Number(fontSize.value) : undefined });
});
ink.addEventListener('input', () => {
  ink.parentElement.style.setProperty('--swatch', ink.value);
  applyStyle({ color: ink.value });
});

function updateWidth() {
  const width = `${widthControl.value}%`;
  preview.style.setProperty('--preview-width', width);
  widthValue.value = width;
}

widthControl.addEventListener('input', updateWidth);
document.querySelector('#reset').addEventListener('click', reset);
reset();
