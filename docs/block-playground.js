/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-07
 * @description Browser-only block editor and Widget example for the documentation site.
 */
import {
  appendInlineText, focusInlineText, inlineOffset, inlineSelection, renderInlineText,
  restoreInlineSelection, splitInlineText, toggleInlineFormat,
} from './block-inline-text.js';

const phone = document.querySelector('#phone-preview');
const canvas = document.querySelector('#phone-document');
const actions = document.querySelector('#phone-actions');
const insertButton = document.querySelector('#block-insert');
const insertOptions = document.querySelector('#block-insert-options');
const formatButton = document.querySelector('#block-format');
const formatOptions = document.querySelector('#block-format-options');
const inlineButtons = [...actions.querySelectorAll('[data-inline-format]')];
const announcement = document.querySelector('#block-announcement');
const modeButtons = [...phone.querySelectorAll('[data-mode]')];
const documentEnd = document.createElement('button');
documentEnd.type = 'button';
documentEnd.className = 'document-end';
documentEnd.setAttribute('aria-label', 'Add paragraph at the end');
documentEnd.addEventListener('click', () => {
  focusBlock(insertBlock({ type: 'paragraph', text: '' }, blocks.length), 0);
});

const blocks = [
  { type: 'heading', text: 'A weekend in the Dolomites' },
  { type: 'paragraph', text: 'An early start, a quiet trail, and coffee by the lake. A few things I want to remember.' },
  // Giordano Rossoni, Unsplash: https://unsplash.com/photos/_IMpvalijxk
  {
    type: 'image',
    src: './lake-braies.webp',
    caption: 'Lago di Braies · Photo by Giordano Rossoni',
  },
  { type: 'callout', text: 'Go early to catch the first light on the lake.' },
  { type: 'list', items: [{ text: 'Pack a light layer.' }, { text: 'Walk the east shore.' }] },
];

let activeBlock;
let activeSide;
let preview = false;
let focusedInlineField;
let savedSelection;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function textField({ tag, label, value, placeholder, update }) {
  if (preview) return element(tag, 'block-text', value);
  const input = element('textarea', 'block-text');
  input.rows = 1;
  input.value = value;
  input.placeholder = placeholder;
  input.setAttribute('aria-label', label);
  if (CSS.supports('field-sizing', 'content')) {
    input.addEventListener('input', () => update(input.value));
  } else {
    function resize() {
      input.style.height = 'auto';
      input.style.height = `${input.scrollHeight}px`;
    }
    requestAnimationFrame(resize);
    input.addEventListener('input', () => {
      update(input.value);
      resize();
    });
  }
  return input;
}

function onEnter(field, action) {
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    action();
  });
  field.addEventListener('beforeinput', event => {
    if (event.isComposing || !['insertLineBreak', 'insertParagraph'].includes(event.inputType)) return;
    event.preventDefault();
    action();
  });
}

function isTextBlock(block) {
  return block?.type === 'paragraph' || block?.type === 'heading';
}

function editableTextBlock(block) {
  const heading = block.type === 'heading';
  const field = renderInlineText({
    tag: heading ? 'h3' : 'p', label: heading ? 'Heading' : 'Paragraph',
    model: block, placeholder: heading ? 'Heading' : 'Write something…', preview,
  });
  if (preview) return field;

  onEnter(field, () => {
    const index = blocks.indexOf(block);
    const tail = splitInlineText(field);
    const next = { type: tail.text ? block.type : 'paragraph', ...tail };
    const becomesParagraph = heading && !block.text;
    if (becomesParagraph) block.type = 'paragraph';
    focusBlock(insertBlock(next, index + 1), 0);
    if (becomesParagraph) replaceBlockRow(block);
  });
  field.addEventListener('keydown', event => {
    if (event.key !== 'Backspace' || event.isComposing || inlineOffset(field) !== 0) return;
    const previous = blocks[blocks.indexOf(block) - 1];
    if (!previous) return;
    event.preventDefault();
    if (isTextBlock(previous)) {
      const caret = previous.text.length;
      const row = rows.get(previous);
      appendInlineText(row.querySelector('[contenteditable]'), block);
      focusBlock(row, caret);
      removeBlock(block);
    } else {
      focusBlockEnd(previous);
      if (!block.text) removeBlock(block);
    }
  });
  return field;
}

function listBlock(block) {
  const list = element('ul', 'block-list');
  block.items.forEach((value, index) => {
    const item = element('li', 'block-list-item');
    const field = renderInlineText({
      tag: 'span', label: 'List item', model: value, placeholder: 'List item', preview,
    });
    if (!preview) {
      onEnter(field, () => {
        if (!value.text) {
          const before = block.items.slice(0, index);
          const after = block.items.slice(index + 1);
          const paragraph = { type: 'paragraph', text: '' };
          const replacement = [];
          if (before.length) replacement.push({ type: 'list', items: before });
          replacement.push(paragraph);
          if (after.length) replacement.push({ type: 'list', items: after });
          blocks.splice(blocks.indexOf(block), 1, ...replacement);
          renderDocument();
          focusBlock(rows.get(paragraph), 0);
          return;
        }
        const tail = splitInlineText(field);
        block.items.splice(index + 1, 0, tail);
        redrawList(index + 1, 0);
      });
      field.addEventListener('keydown', event => {
        if (event.key === 'Backspace' && !event.isComposing && !value.text && block.items.length > 1) {
          event.preventDefault();
          block.items.splice(index, 1);
          const previous = Math.max(0, index - 1);
          redrawList(previous, index ? block.items[previous].text.length : 0);
        }
      });
    }
    item.append(field);
    list.append(item);
  });
  return list;

  function redrawList(index, caret) {
    const nextList = listBlock(block);
    list.replaceWith(nextList);
    focusInlineText(nextList.querySelectorAll('[contenteditable]')[index], caret);
  }
}

function imageBlock(block) {
  const figure = element('figure', 'block-image');
  if (block.src) {
    const image = element('img');
    image.src = block.src;
    image.alt = block.caption || 'Document image';
    figure.append(image);
  } else if (preview) {
    figure.hidden = true;
  }

  if (!preview) {
    const pickerLabel = block.src ? 'Replace image' : 'Choose image';
    const picker = element('button', 'image-picker', pickerLabel);
    picker.type = 'button';
    const fileInput = element('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/png,image/jpeg,image/webp,image/gif,image/avif';
    fileInput.setAttribute('aria-label', pickerLabel);
    fileInput.hidden = true;
    picker.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;
      if (!fileInput.accept.split(',').includes(file.type)) {
        announcement.textContent = 'Choose a PNG, JPEG, WebP, GIF, or AVIF image.';
        return;
      }
      if (block.src?.startsWith('blob:')) URL.revokeObjectURL(block.src);
      block.src = URL.createObjectURL(file);
      const nextFigure = imageBlock(block);
      figure.replaceWith(nextFigure);
      nextFigure.querySelector('textarea').focus();
    });
    figure.append(picker, fileInput);
  }

  if (block.src) {
    figure.append(textField({
      tag: 'figcaption', label: 'Image caption', value: block.caption,
      placeholder: 'Add a caption',
      update: text => {
        block.caption = text;
        figure.querySelector('img').alt = text || 'Document image';
      },
    }));
  }
  return figure;
}

const definitions = {
  paragraph: {
    label: 'Paragraph', icon: '¶',
    create: () => ({ text: '' }),
    render: editableTextBlock,
  },
  heading: {
    label: 'Heading', icon: 'H',
    create: () => ({ text: '' }),
    render: editableTextBlock,
  },
  list: {
    label: 'List', icon: '≡',
    create: () => ({ items: [{ text: '' }] }),
    render: listBlock,
  },
  image: {
    label: 'Image', icon: '▧',
    create: () => ({ caption: '' }),
    render: imageBlock,
  },
  divider: {
    label: 'Divider', icon: '—',
    create: () => ({}),
    render: () => element('hr', 'block-divider'),
  },
  callout: {
    label: 'Callout', icon: '✦',
    create: () => ({ text: 'Something worth remembering.' }),
    render: block => {
      const callout = element('aside', 'block-callout');
      const symbol = element('span', 'callout-symbol', '✦');
      symbol.setAttribute('aria-hidden', 'true');
      callout.append(symbol, textField({
        tag: 'p', label: 'Callout', value: block.text, placeholder: 'Callout',
        update: text => { block.text = text; },
      }));
      return callout;
    },
  },
};

const rows = new Map();

function selectBlock(block, side) {
  rows.get(activeBlock)?.classList.remove('is-active');
  activeBlock = block;
  activeSide = side;
  rows.get(block)?.classList.add('is-active');
  syncToolbar();
}

function insertBlock(block, index) {
  blocks.splice(index, 0, block);
  const row = renderBlock(block);
  canvas.insertBefore(row, rows.get(blocks[index + 1]) ?? documentEnd);
  selectBlock(block);
  return row;
}

function replaceBlockRow(block) {
  const oldRow = rows.get(block);
  const row = renderBlock(block);
  oldRow.replaceWith(row);
  return row;
}

function removeBlock(block) {
  const index = blocks.indexOf(block);
  if (block.src?.startsWith('blob:')) URL.revokeObjectURL(block.src);
  blocks.splice(index, 1);
  rows.get(block).remove();
  rows.delete(block);
  selectBlock(blocks[index - 1]);
}

function focusBlock(row, caret) {
  const target = row.querySelector('.block-text, .image-picker') ?? insertButton;
  row.scrollIntoView({ block: 'nearest', container: 'nearest' });
  if (target.isContentEditable) focusInlineText(target, caret);
  else target.focus({ preventScroll: true });
}

function focusBlockEnd(block) {
  const row = rows.get(block);
  const edge = row.querySelector('[data-edge="after"] textarea');
  if (edge) {
    edge.focus();
    return;
  }
  focusInlineText([...row.querySelectorAll('[contenteditable]')].at(-1));
}

function widgetEdge(block, row, side) {
  const edge = element('span', 'block-edge');
  edge.dataset.edge = side;
  const field = element('textarea', 'block-edge-input');
  field.rows = 1;
  field.spellcheck = false;
  field.setAttribute('aria-label', `${side === 'before' ? 'Before' : 'After'} ${definitions[block.type].label}`);
  edge.append(field);

  function insertParagraph(text) {
    const index = blocks.indexOf(block) + (side === 'after' ? 1 : 0);
    field.value = '';
    focusBlock(insertBlock({ type: 'paragraph', text }, index), text.length);
  }

  onEnter(field, () => insertParagraph(''));
  field.addEventListener('input', event => {
    if (!event.isComposing && field.value) insertParagraph(field.value);
  });
  field.addEventListener('compositionend', () => {
    if (field.value) insertParagraph(field.value);
  });
  field.addEventListener('blur', () => { delete row.dataset.selected; });
  field.addEventListener('keydown', event => {
    if (event.key !== 'Backspace' || event.isComposing) return;
    event.preventDefault();
    const index = blocks.indexOf(block);
    if (side === 'before') {
      const previous = blocks[index - 1];
      if (previous) focusBlockEnd(previous);
    } else if (row.dataset.selected) {
      removeBlock(block);
      focusBlock(insertBlock({ type: 'paragraph', text: '' }, index), 0);
    } else {
      row.dataset.selected = 'true';
    }
  });
  return edge;
}

function renderBlock(block) {
  const row = element('div', 'document-block');
  row.dataset.block = block.type;
  row.append(definitions[block.type].render(block));
  if (!preview) {
    const selectRow = event => selectBlock(block, event.target.closest('[data-edge]')?.dataset.edge);
    row.addEventListener('pointerdown', selectRow);
    row.addEventListener('focusin', selectRow);
    if (!isTextBlock(block) && block.type !== 'list') {
      row.append(widgetEdge(block, row, 'before'), widgetEdge(block, row, 'after'));
    }
    const remove = element('button', 'remove-block', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove block');
    remove.title = 'Remove block';
    remove.addEventListener('click', () => {
      removeBlock(block);
      insertButton.focus();
    });
    row.append(remove);
  }
  rows.set(block, row);
  return row;
}

function formatField() {
  const row = rows.get(activeBlock ?? blocks[0]);
  return row?.contains(focusedInlineField) ? focusedInlineField : row?.querySelector('[contenteditable]');
}

function syncToolbar() {
  const field = formatField();
  formatButton.disabled = !field;
  for (const button of inlineButtons) {
    button.disabled = !field;
    const pressed = field === document.activeElement && document.queryCommandState(button.dataset.inlineFormat);
    button.setAttribute('aria-pressed', String(pressed));
  }
}

canvas.addEventListener('focusin', event => {
  if (!event.target.isContentEditable || focusedInlineField === event.target) return;
  focusedInlineField = event.target;
  savedSelection = undefined;
});
document.addEventListener('selectionchange', () => {
  const range = focusedInlineField && inlineSelection(focusedInlineField);
  if (range) savedSelection = range.cloneRange();
  syncToolbar();
});

for (const button of inlineButtons) {
  button.addEventListener('pointerdown', event => {
    if (formatField() === document.activeElement) event.preventDefault();
  });
  button.addEventListener('click', () => {
    const field = formatField();
    if (!field) return;
    if (document.activeElement !== field) {
      const range = focusedInlineField === field && savedSelection;
      focusInlineText(field);
      if (range && field.contains(range.commonAncestorContainer)) restoreInlineSelection(range);
    }
    toggleInlineFormat(field, button.dataset.inlineFormat);
    syncToolbar();
  });
}

const menus = [[insertButton, insertOptions], [formatButton, formatOptions]];
let openMenu;

function showMenu(trigger) {
  openMenu = trigger;
  for (const [button, panel] of menus) {
    const opened = button === trigger;
    panel.hidden = !opened;
    button.setAttribute('aria-expanded', String(opened));
    if (opened) panel.querySelector('button').focus();
  }
}

function blockOption(definition) {
  const option = element('button', 'insert-option');
  option.type = 'button';
  const icon = element('span', 'insert-icon', definition.icon);
  icon.setAttribute('aria-hidden', 'true');
  option.append(icon, definition.label);
  return option;
}

for (const [type, definition] of Object.entries(definitions)) {
  const option = blockOption(definition);
  option.addEventListener('click', () => {
    const block = { type, ...definition.create() };
    const replaceEmpty = isTextBlock(activeBlock) && !activeBlock.text.trim() && !isTextBlock(block) && type !== 'list';
    let index = blocks.length;
    if (activeBlock) {
      index = blocks.indexOf(activeBlock);
      if (replaceEmpty) removeBlock(activeBlock);
      else if (activeSide !== 'before') index += 1;
    }
    const row = insertBlock(block, index);
    showMenu();
    focusBlock(row);
    announcement.textContent = `${definition.label} inserted.`;
  });
  insertOptions.append(option);
}

for (const type of ['paragraph', 'heading', 'list']) {
  const option = blockOption(definitions[type]);
  option.addEventListener('click', () => {
    const block = activeBlock ?? blocks[0];
    const field = formatField();
    const range = focusedInlineField === field && savedSelection;
    const caret = inlineOffset(field, range && field.contains(range.commonAncestorContainer) ? range : undefined);
    showMenu();
    if (block.type === type) {
      focusInlineText(field, caret);
      return;
    }
    const index = blocks.indexOf(block);
    let replacement;
    if (block.type === 'list') {
      const row = rows.get(block);
      const itemIndex = [...row.querySelectorAll('[contenteditable]')].indexOf(field);
      const leading = block.items.slice(0, itemIndex);
      const trailing = block.items.slice(itemIndex + 1);
      replacement = { type, ...block.items[itemIndex] };
      const next = [];
      if (leading.length) next.push({ type: 'list', items: leading });
      next.push(replacement);
      if (trailing.length) next.push({ type: 'list', items: trailing });
      blocks.splice(index, 1, ...next);
    } else {
      const { text, content } = block;
      replacement = type === 'list' ? { type, items: [{ text, content }] } : { type, text, content };
      blocks[index] = replacement;
    }
    renderDocument();
    focusBlock(rows.get(replacement), caret);
  });
  formatOptions.append(option);
}

for (const [button] of menus) {
  button.addEventListener('click', () => showMenu(openMenu === button ? undefined : button));
}
actions.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !openMenu) return;
  const trigger = openMenu;
  showMenu();
  trigger.focus();
});
document.addEventListener('pointerdown', event => {
  if (openMenu && !actions.contains(event.target)) showMenu();
});

function renderDocument() {
  rows.clear();
  canvas.replaceChildren(...blocks.map(renderBlock));
  if (!preview) {
    canvas.append(documentEnd);
    selectBlock(activeBlock);
  }
}

for (const button of modeButtons) {
  button.addEventListener('click', () => {
    const nextPreview = button.dataset.mode === 'preview';
    if (preview === nextPreview) return;
    preview = nextPreview;
    showMenu();
    actions.hidden = preview;
    phone.classList.toggle('is-preview', preview);
    for (const modeButton of modeButtons) {
      modeButton.setAttribute('aria-pressed', String(modeButton === button));
    }
    renderDocument();
  });
}
renderDocument();

const code = document.querySelector('#widget-code');
const copy = document.querySelector('#copy-widget-code');
fetch('./callout-example.txt')
  .then(response => {
    if (!response.ok) throw new Error('Example unavailable');
    return response.text();
  })
  .then(source => {
    const example = source.replace(/^\/\*\*[\s\S]*?\*\/\s*/, '');
    const tokens = /('[^'\n]*'|\b(?:import|from|function|return|const|export|type)\b)/g;
    for (const [index, token] of example.split(tokens).entries()) {
      code.append(index % 2 ? element('span', token.startsWith("'") ? 'code-string' : 'code-keyword', token) : token);
    }
    copy.disabled = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(example);
        copy.textContent = 'Copied';
        announcement.textContent = 'Widget example copied.';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(range);
        announcement.textContent = 'Code selected. Copy it using your browser.';
      }
    });
  })
  .catch(() => { code.textContent = 'The code example could not be loaded.'; });
