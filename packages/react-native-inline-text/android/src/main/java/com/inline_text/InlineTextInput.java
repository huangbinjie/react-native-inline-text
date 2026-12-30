package com.inline_text;

import static com.inline_text.InlineTextFormat.*;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.res.ColorStateList;
import androidx.core.graphics.ColorUtils;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.DrawableWrapper;
import android.os.Build;
import android.os.Bundle;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.SpannableStringBuilder;
import android.text.TextWatcher;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputConnectionWrapper;
import android.view.inputmethod.InputMethodManager;
import android.view.inputmethod.TextAttribute;
import android.widget.EditText;
import com.inline_text.InlineTextFormat.Range;
import java.util.Collections;
import java.util.Map;
import org.json.JSONObject;

final class InlineTextInput extends EditText {
  interface Events {
    void document(JSONObject event);
    void selection(JSONObject event);
    void contentSizeChanged();
  }

  private static final int INPUT_TYPE = InputType.TYPE_CLASS_TEXT
      | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES;

  private final Events events;
  private final int originalTextColor;
  private final int originalHighlightColor;
  private final ColorStateList originalHintColor;
  private final InlineTextLinkGesture linkGesture;
  private final Runnable synchronize = this::sync;
  private InlineTextFormat format;
  private Range selection = new Range(0, 0);
  private Map<String, Object> typingStyle = Collections.emptyMap();
  private PendingEdit pending;
  private Range insertion;
  private boolean rejectedPartialEdit;
  private String lastSelectionState;
  private String pendingDefaults;
  private boolean defaultsChanged;
  private boolean initialized;
  private boolean updating;
  private boolean editable = true;
  private boolean scrollEnabled = true;
  private boolean singleLine;
  private int batchDepth;
  boolean interceptStructuralKeys;
  boolean interceptHtmlPaste;

  InlineTextInput(Context context, Events events) {
    super(context);
    this.events = events;
    originalTextColor = getCurrentTextColor();
    originalHintColor = getHintTextColors();
    originalHighlightColor = getHighlightColor();
    setBackground(null);
    setPadding(0, 0, 0, 0);
    setIncludeFontPadding(false);
    setHorizontallyScrolling(false);
    setInputType(INPUT_TYPE);
    if (Build.VERSION.SDK_INT >= 29 && getTextCursorDrawable() != null) {
      // Empty lines ignore LineHeightSpan. Preserve the system cursor padding and blink behavior.
      setTextCursorDrawable(new DrawableWrapper(getTextCursorDrawable()) {
        @Override public void setBounds(int left, int top, int right, int bottom) {
          int height = minimumContentHeight();
          if (length() == 0 && height > 0 && getLayout() != null) {
            bottom += height - getLayout().getLineBottom(0);
          }
          super.setBounds(left, top, right, bottom);
        }
      });
    }
    setImeOptions(EditorInfo.IME_FLAG_NO_EXTRACT_UI);
    setFilters(new InputFilter[] {(source, start, end, dest, destStart, destEnd) -> {
      Range range = new Range(destStart, destEnd);
      rejectedPartialEdit = !range.equals(snap(dest, range));
      if (rejectedPartialEdit) return dest.subSequence(destStart, destEnd);
      if (singleLine && !updating && end > start) {
        String inserted = source.subSequence(start, end).toString();
        if (inserted.indexOf('\n') >= 0 || inserted.indexOf('\r') >= 0) {
          return inserted.replaceAll("\\s*[\\r\\n]+\\s*", " ").trim();
        }
      }
      return null;
    }});
    addTextChangedListener(new TextWatcher() {
      @Override
      public void beforeTextChanged(CharSequence text, int start, int count, int after) {
        if (initialized && !updating && pending == null && batchDepth == 0) {
          trackSelection(selectionFromView());
        }
      }

      @Override
      public void onTextChanged(CharSequence text, int start, int before, int count) {
        recordNativeEdit(start, before, count);
      }

      @Override
      public void afterTextChanged(Editable text) {
        afterNativeEdit(text);
      }
    });
    linkGesture = new InlineTextLinkGesture(this, link -> publish(jsonObject("link", link)));
  }

  void updateProps(String initialContent, String defaults) {
    if (!initialized) {
      format = new InlineTextFormat(this, originalTextColor, defaults);
      initialized = true;
      format.updateView();
      SpannableStringBuilder content = decode(initialContent, format);
      install(content == null ? new SpannableStringBuilder() : content, new Range(0, 0));
    } else {
      pendingDefaults = defaults;
      defaultsChanged = true;
      scheduleSync();
    }
  }

  int minimumContentHeight() {
    return format == null ? 0 : format.minimumHeight();
  }

  @Override
  protected void onDraw(Canvas canvas) {
    if (format != null) format.drawInputBackgrounds(getText(), canvas);
    super.onDraw(canvas);
  }

  void setSelectionTint(Integer color) {
    // Match the 32% selection fill on iOS without fading the caret or handles.
    setHighlightColor(color == null ? originalHighlightColor : ColorUtils.setAlphaComponent(color, 82));
    if (Build.VERSION.SDK_INT >= 29) {
      tint(getTextCursorDrawable(), color);
      tint(getTextSelectHandle(), color);
      tint(getTextSelectHandleLeft(), color);
      tint(getTextSelectHandleRight(), color);
    }
  }

  private void tint(Drawable drawable, Integer color) {
    if (drawable == null) return;
    if (color == null) drawable.mutate().setTintList(null);
    else drawable.mutate().setTint(color);
  }

  void setPlaceholderTint(Integer color) {
    setHintTextColor(color == null ? originalHintColor : ColorStateList.valueOf(color));
  }

  void setEditable(boolean value) {
    if (editable == value) return;
    if (!value && hasFocus()) blur();
    editable = value;
    setFocusableInTouchMode(value);
    setFocusable(value);
    setCursorVisible(value);
    setShowSoftInputOnFocus(value);
  }

  @Override
  public void onInitializeAccessibilityNodeInfo(AccessibilityNodeInfo info) {
    super.onInitializeAccessibilityNodeInfo(info);
    if (editable) return;
    info.setEditable(false);
    info.removeAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_TEXT);
    info.removeAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_CUT);
    info.removeAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_PASTE);
  }

  @Override
  public boolean performAccessibilityAction(int action, Bundle arguments) {
    if (!editable && (action == AccessibilityNodeInfo.ACTION_SET_TEXT
        || action == AccessibilityNodeInfo.ACTION_CUT || action == AccessibilityNodeInfo.ACTION_PASTE)) {
      return false;
    }
    return super.performAccessibilityAction(action, arguments);
  }

  void setSpellCheck(boolean value) {
    int type = value ? INPUT_TYPE : INPUT_TYPE | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS;
    if (getInputType() == type) return;
    setRawInputType(type);
    if (hasFocus()) keyboard().restartInput(this);
  }

  void setSingleLineMode(boolean value) {
    if (singleLine == value) return;
    singleLine = value;
    setHorizontallyScrolling(value);
    setMaxLines(value ? 1 : Integer.MAX_VALUE);
  }

  void setScrolling(boolean value) {
    scrollEnabled = value;
    if (!value) super.scrollTo(0, 0);
  }

  @Override
  public void scrollTo(int x, int y) {
    if (scrollEnabled) super.scrollTo(x, y);
  }

  @Override
  public boolean bringPointIntoView(int offset) {
    return scrollEnabled && super.bringPointIntoView(offset);
  }

  @Override
  public boolean onTouchEvent(MotionEvent event) {
    boolean link = linkGesture.onTouchEvent(event);
    return super.onTouchEvent(event) || link;
  }

  void focus() {
    if (editable && requestFocus()) keyboard().showSoftInput(this, InputMethodManager.SHOW_IMPLICIT);
  }

  void blur() {
    clearFocus();
    keyboard().hideSoftInputFromWindow(getWindowToken(), 0);
  }

  private InputMethodManager keyboard() {
    return getContext().getSystemService(InputMethodManager.class);
  }

  @Override
  public boolean onCheckIsTextEditor() {
    return editable && super.onCheckIsTextEditor();
  }

  @Override
  protected void onFocusChanged(boolean focused, int direction, android.graphics.Rect previous) {
    super.onFocusChanged(focused, direction, previous);
    if (!initialized || updating) return;
    if (!focused) finishComposition();
    publish(jsonObject("focus", focused));
  }

  @Override
  protected void onSelectionChanged(int start, int end) {
    super.onSelectionChanged(start, end);
    if (initialized && !updating) scheduleSync();
  }

  private void recordNativeEdit(int start, int before, int count) {
    if (updating || !initialized || rejectedPartialEdit) return;
    if (pending == null) pending = new PendingEdit(start, before, count);
    else pending.include(start, before, count);
    insertion = new Range(start, start + count);
  }

  private void afterNativeEdit(Editable text) {
    if (updating || !initialized) return;
    if (insertion != null) {
      if (insertion.empty()) joinAnnotations(text, insertion.start());
      else format.setStyle(text, insertion, typingStyle);
      format.ensureLineHeight(text);
      insertion = null;
      events.contentSizeChanged();
    }
    scheduleSync();
  }

  @Override
  public void beginBatchEdit() {
    super.beginBatchEdit();
    if (batchDepth++ == 0 && initialized && !updating && pending == null) {
      trackSelection(selectionFromView());
    }
  }

  @Override
  public void endBatchEdit() {
    super.endBatchEdit();
    if (batchDepth > 0) batchDepth--;
    if (initialized && batchDepth == 0) scheduleSync();
  }

  private void scheduleSync() {
    removeCallbacks(synchronize);
    post(synchronize);
  }

  private Range selectionFromView() {
    Editable text = getText();
    int start = Math.max(0, Math.min(getSelectionStart(), getSelectionEnd()));
    int end = Math.max(0, Math.max(getSelectionStart(), getSelectionEnd()));
    return snap(text, new Range(boundary(text, start), boundary(text, end)));
  }

  private void trackSelection(Range next) {
    if (next.equals(selection)) return;
    selection = next;
    int offset = selection.empty() && selection.start() > 0 ? selection.start() - 1 : selection.start();
    typingStyle = styleAt(getText(), offset);
  }

  private boolean composing() {
    return BaseInputConnection.getComposingSpanStart(getText()) >= 0;
  }

  private void sync() {
    sync(false);
  }

  private void sync(boolean force) {
    if (updating || (!force && batchDepth != 0) || composing()) return;
    Editable text = getText();
    Range next = selectionFromView();
    // Preserve reversed Android gesture selections when their endpoints are valid.
    if (next.start() != Math.min(getSelectionStart(), getSelectionEnd())
        || next.end() != Math.max(getSelectionStart(), getSelectionEnd())) {
      setSelection(next.start(), next.end());
    }
    if (pending != null) {
      selection = next;
      Range removed = new Range(pending.start, pending.previousEnd);
      Range inserted = new Range(pending.start, pending.currentEnd);
      pending = null;
      if (!removed.empty() || !inserted.empty()) {
        publish(jsonObject("edit", jsonObject("kind", "replace", "range", removed.json(), "inserted", encode(text, inserted))));
      }
    } else {
      trackSelection(next);
    }
    if (defaultsChanged) {
      defaultsChanged = false;
      format = new InlineTextFormat(this, originalTextColor, pendingDefaults);
      format.updateView();
      format.refresh(text);
      events.contentSizeChanged();
    }
    JSONObject state = format.selectionState(text, selection, typingStyle);
    String serialized = state.toString();
    if (!serialized.equals(lastSelectionState)) {
      lastSelectionState = serialized;
      events.selection(state);
    }
  }

  private void publish(JSONObject event) {
    try {
      event.put("selection", selection.json());
    } catch (org.json.JSONException impossible) {
      throw new IllegalArgumentException(impossible);
    }
    events.document(event);
  }

  private void finishComposition() {
    boolean wasComposing = composing();
    if (wasComposing) BaseInputConnection.removeComposingSpans(getText());
    sync(true);
    if (wasComposing && hasFocus()) keyboard().restartInput(this);
  }

  void select(int start, int end) {
    finishComposition();
    Range target = validRange(start, end, getText());
    if (target == null) return;
    setSelectionRange(target);
    sync();
  }

  private void setSelectionRange(Range target) {
    Range snapped = snap(getText(), target);
    super.setSelection(snapped.start(), snapped.end());
    trackSelection(snapped);
  }

  void setCaretFromPoint(float x, float y) {
    int offset = getOffsetForPosition(x, y);
    if (offset < 0) return;
    int caret = boundary(getText(), offset);
    select(caret, caret);
    focus();
  }

  void applyStyle(String payload) {
    JSONObject request = parse(payload);
    if (request == null) return;
    Map<String, Object> changes = readStyle(request.optJSONObject("patch"), true, false);
    if (changes == null) return;
    finishComposition();
    if (request.has("selection")) {
      Range target = readRange(request.optJSONObject("selection"), getText());
      if (target == null) return;
      setSelectionRange(target);
    }
    if (selection.empty()) {
      typingStyle = patch(typingStyle, changes);
    } else {
      Editable text = getText();
      boolean changed = false;
      for (Run run : runs(text, selection)) {
        Map<String, Object> style = patch(run.style(), changes);
        if (style.equals(run.style())) continue;
        format.setStyle(text, run.range(), style);
        changed = true;
      }
      typingStyle = styleAt(text, selection.start());
      if (changed) {
        publish(jsonObject("edit", jsonObject(
            "kind", "style", "range", selection.json(), "patch", new JSONObject(changes))));
        events.contentSizeChanged();
      }
    }
    sync();
  }

  void replaceContent(String payload, int start, int end) {
    SpannableStringBuilder content = decode(payload, format);
    if (content == null) return;
    Range target = validRange(start, end, content);
    if (target == null) return;
    boolean restartKeyboard = composing();
    if (!restartKeyboard) sync(true);
    install(content, snap(content, target));
    if (restartKeyboard && hasFocus()) keyboard().restartInput(this);
    publish(jsonObject("content", encode(getText(), new Range(0, getText().length()))));
    sync();
  }

  private void install(SpannableStringBuilder content, Range target) {
    updating = true;
    pending = null;
    format.refresh(content);
    setText(content, BufferType.EDITABLE);
    setSelection(target.start(), target.end());
    selection = target;
    typingStyle = styleAt(getText(), selection.empty() && selection.start() > 0 ? selection.start() - 1 : selection.start());
    updating = false;
    events.contentSizeChanged();
    scheduleSync();
  }

  void flushEdits(int requestId) {
    finishComposition();
    publish(jsonObject("flushId", requestId));
  }

  private boolean structural(String key, boolean shift) {
    if (!editable || !interceptStructuralKeys) return false;
    if (singleLine && "Enter".equals(key) && composing()) finishComposition();
    if (composing()) return false;
    Range current = selectionFromView();
    if ("Backspace".equals(key) && (current.start() != 0 || !current.empty())) return false;
    sync(true);
    publish(jsonObject("key", key, "shiftKey", shift));
    return true;
  }

  @Override
  public boolean onKeyDown(int keyCode, KeyEvent event) {
    if (keyCode == KeyEvent.KEYCODE_ENTER && structural("Enter", event.isShiftPressed())) return true;
    if (keyCode == KeyEvent.KEYCODE_TAB && structural("Tab", event.isShiftPressed())) return true;
    if (keyCode == KeyEvent.KEYCODE_DEL && structural("Backspace", event.isShiftPressed())) return true;
    if (editable && (keyCode == KeyEvent.KEYCODE_DEL || keyCode == KeyEvent.KEYCODE_FORWARD_DEL)
        && !composing()) {
      Range current = selectionFromView();
      if (current.empty()) {
        Editable text = getText();
        int offset = current.start();
        Range neighbor = keyCode == KeyEvent.KEYCODE_DEL
            ? new Range(Math.max(0, offset - 1), offset)
            : new Range(offset, Math.min(text.length(), offset + 1));
        Range expanded = snap(text, neighbor);
        if (!neighbor.equals(expanded)) {
          text.delete(expanded.start(), expanded.end());
          return true;
        }
      }
    }
    return super.onKeyDown(keyCode, event);
  }

  @Override
  public boolean onTextContextMenuItem(int id) {
    if (editable && (id == android.R.id.paste || id == android.R.id.pasteAsPlainText)) {
      ClipboardManager clipboard = getContext().getSystemService(ClipboardManager.class);
      ClipData data = clipboard.getPrimaryClip();
      if (data == null || data.getItemCount() == 0) return false;
      finishComposition();
      Range current = selectionFromView();
      ClipData.Item item = data.getItemAt(0);
      String html = item.getHtmlText();
      if (!singleLine && interceptHtmlPaste && id == android.R.id.paste && html != null && !html.isEmpty()) {
        publish(jsonObject("html", html));
      } else {
        CharSequence plain = item.getText();
        if (plain == null) return false;
        String value = plain.toString();
        if (singleLine) value = value.trim();
        if (!singleLine || !value.isEmpty()) getText().replace(current.start(), current.end(), value);
      }
      return true;
    }
    return super.onTextContextMenuItem(id);
  }

  @Override
  public InputConnection onCreateInputConnection(EditorInfo outAttrs) {
    if (!editable) return null;
    InputConnection connection = super.onCreateInputConnection(outAttrs);
    if (connection == null) return null;
    return new InputConnectionWrapper(connection, false) {
      @Override
      public boolean commitText(CharSequence text, int newCursorPosition) {
        return interceptCommit(text) || super.commitText(text, newCursorPosition);
      }

      @Override
      public boolean commitText(CharSequence text, int newCursorPosition, TextAttribute attribute) {
        return interceptCommit(text) || super.commitText(text, newCursorPosition, attribute);
      }

      @Override
      public boolean setComposingText(CharSequence text, int newCursorPosition) {
        if (!composing()) sync();
        return super.setComposingText(text, newCursorPosition);
      }

      @Override
      public boolean setComposingText(CharSequence text, int newCursorPosition, TextAttribute attribute) {
        if (!composing()) sync();
        return super.setComposingText(text, newCursorPosition, attribute);
      }

      @Override
      public boolean finishComposingText() {
        boolean result = super.finishComposingText();
        scheduleSync();
        return result;
      }

      @Override
      public boolean setSelection(int start, int end) {
        Editable text = getText();
        Range range = validRange(Math.min(start, end), Math.max(start, end), text);
        if (range == null) return false;
        range = snap(text, range);
        return start <= end ? super.setSelection(range.start(), range.end()) : super.setSelection(range.end(), range.start());
      }

      @Override
      public boolean setComposingRegion(int start, int end) {
        return canCompose(start, end) && super.setComposingRegion(start, end);
      }

      @Override
      public boolean setComposingRegion(int start, int end, TextAttribute attribute) {
        return canCompose(start, end) && super.setComposingRegion(start, end, attribute);
      }

      @Override
      public boolean deleteSurroundingText(int before, int after) {
        return (before > 0 && after == 0 && structural("Backspace", false))
            || deleteExpanded(deletionAnchors(), before, after) || super.deleteSurroundingText(before, after);
      }

      @Override
      public boolean deleteSurroundingTextInCodePoints(int before, int after) {
        if (before < 0 || after < 0) return false;
        if (before > 0 && after == 0 && structural("Backspace", false)) return true;
        Range current = deletionAnchors();
        Editable text = getText();
        int availableBefore = Character.codePointCount(text, 0, current.start());
        int availableAfter = Character.codePointCount(text, current.end(), text.length());
        int start = Character.offsetByCodePoints(text, current.start(), -Math.min(before, availableBefore));
        int end = Character.offsetByCodePoints(text, current.end(), Math.min(after, availableAfter));
        return deleteExpanded(current, current.start() - start, end - current.end())
            || super.deleteSurroundingTextInCodePoints(before, after);
      }
    };
  }

  private boolean interceptCommit(CharSequence text) {
    return ("\n".contentEquals(text) && structural("Enter", false))
        || ("\t".contentEquals(text) && structural("Tab", false));
  }

  private boolean canCompose(int start, int end) {
    Editable text = getText();
    Range range = validRange(Math.min(start, end), Math.max(start, end), text);
    if (range == null || !range.equals(snap(text, range))) return false;
    for (Annotation annotation : text.getSpans(range.start(), range.end(), Annotation.class)) {
      if ("atomic".equals(annotation.kind) && !range.empty()) return false;
    }
    if (!composing()) sync();
    return true;
  }

  private Range deletionAnchors() {
    Range current = selectionFromView();
    int start = BaseInputConnection.getComposingSpanStart(getText());
    if (start < 0) return current;
    int end = BaseInputConnection.getComposingSpanEnd(getText());
    return new Range(Math.min(current.start(), start), Math.max(current.end(), end));
  }

  private boolean deleteExpanded(Range anchors, int before, int after) {
    if (before < 0 || after < 0) return false;
    Editable text = getText();
    int start = Math.max(0, anchors.start() - before);
    int end = anchors.end() + Math.min(after, text.length() - anchors.end());
    Range left = new Range(start, anchors.start());
    Range right = new Range(anchors.end(), end);
    Range expandedLeft = snap(text, new Range(boundary(text, start), anchors.start()));
    Range expandedRight = snap(text, new Range(anchors.end(), boundary(text, end) == end ? end : end + 1));
    if (left.equals(expandedLeft) && right.equals(expandedRight)) return false;

    if (anchors.empty()) {
      text.delete(expandedLeft.start(), expandedRight.end());
    } else {
      beginBatchEdit();
      if (!expandedRight.empty()) text.delete(expandedRight.start(), expandedRight.end());
      if (!expandedLeft.empty()) text.delete(expandedLeft.start(), expandedLeft.end());
      endBatchEdit();
    }
    return true;
  }
}
