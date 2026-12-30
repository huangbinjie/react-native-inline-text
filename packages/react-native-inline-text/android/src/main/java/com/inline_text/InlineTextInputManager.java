package com.inline_text;

import android.content.Context;
import android.widget.TextView;
import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.ViewManagerDelegate;
import com.facebook.react.viewmanagers.RNITTextInputManagerDelegate;
import com.facebook.react.viewmanagers.RNITTextInputManagerInterface;
import java.util.Map;
import java.util.Objects;
import org.json.JSONObject;

final class InlineTextInputManager extends SimpleViewManager<InlineTextInputManager.Host>
    implements RNITTextInputManagerInterface<InlineTextInputManager.Host> {
  private final RNITTextInputManagerDelegate<Host, InlineTextInputManager> delegate =
      new RNITTextInputManagerDelegate<>(this);

  static final class Host extends InlineTextHost implements InlineTextInput.Events {
    final InlineTextInput input;
    String initialContent;
    String defaults;
    private String appliedDefaults;
    private boolean initialized;
    boolean autoFocus;
    private boolean didAutoFocus;

    Host(Context context) {
      super(context);
      input = new InlineTextInput(context, this);
      addView(input, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
    }

    void updateProps() {
      if (!initialized || !Objects.equals(defaults, appliedDefaults)) {
        input.updateProps(initialContent, defaults);
        appliedDefaults = defaults;
        initialized = true;
      }
      scheduleFocus();
      contentSizeChanged();
    }

    @Override
    protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      scheduleFocus();
    }

    @Override
    public void onWindowFocusChanged(boolean hasWindowFocus) {
      super.onWindowFocusChanged(hasWindowFocus);
      if (hasWindowFocus) scheduleFocus();
    }

    private void scheduleFocus() {
      if (!autoFocus || didAutoFocus || !initialized || !isAttachedToWindow() || !hasWindowFocus()) return;
      didAutoFocus = true;
      post(input::focus);
    }

    @Override
    TextView textView() {
      return input;
    }

    @Override
    int minimumContentHeight() {
      return input.minimumContentHeight();
    }

    @Override
    public void document(JSONObject payload) {
      publish("topDocumentChange", payload);
    }

    @Override
    public void selection(JSONObject payload) {
      publish("topSelectionState", payload);
    }

    @Override
    public void contentSizeChanged() {
      super.contentSizeChanged();
    }
  }

  @Override
  public void setPadding(Host view, int left, int top, int right, int bottom) {
    view.setPadding(left, top, right, bottom);
  }

  @Override
  public String getName() {
    return "RNITTextInput";
  }

  @Override
  protected Host createViewInstance(ThemedReactContext context) {
    return new Host(context);
  }

  @Override
  protected ViewManagerDelegate<Host> getDelegate() {
    return delegate;
  }

  @Override
  protected void onAfterUpdateTransaction(Host view) {
    super.onAfterUpdateTransaction(view);
    view.updateProps();
  }

  @Override
  public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
    return InlineTextHost.directEvents("DocumentChange", "SelectionState", "ContentHeight");
  }

  @Override
  public void setInitialContent(Host view, String value) {
    view.initialContent = value;
  }

  @Override
  public void setDefaultTextStyle(Host view, String value) {
    view.defaults = value;
  }

  @Override
  public void setAutoFocus(Host view, boolean value) {
    view.autoFocus = value;
  }

  @Override
  public void setEditable(Host view, boolean value) {
    view.input.setEditable(value);
  }

  @Override
  public void setPlaceholder(Host view, String value) {
    view.input.setHint(value);
    view.contentSizeChanged();
  }

  @Override
  public void setPlaceholderTextColor(Host view, Integer value) {
    view.input.setPlaceholderTint(value);
  }

  @Override
  public void setSelectionColor(Host view, Integer value) {
    view.input.setSelectionTint(value);
  }

  @Override
  public void setSingleLine(Host view, boolean value) {
    view.input.setSingleLineMode(value);
  }

  @Override
  public void setScrollEnabled(Host view, boolean value) {
    view.input.setScrolling(value);
  }

  @Override
  public void setSpellCheck(Host view, boolean value) {
    view.input.setSpellCheck(value);
  }

  @Override
  public void setInterceptStructuralKeys(Host view, boolean value) {
    view.input.interceptStructuralKeys = value;
  }

  @Override
  public void setInterceptHtmlPaste(Host view, boolean value) {
    view.input.interceptHtmlPaste = value;
  }

  @Override
  public void focus(Host view) {
    view.input.focus();
  }

  @Override
  public void blur(Host view) {
    view.input.blur();
  }

  @Override
  public void setSelection(Host view, int start, int end) {
    view.input.select(start, end);
  }

  @Override
  public void setCaretFromPoint(Host view, float x, float y) {
    float density = view.getResources().getDisplayMetrics().density;
    view.input.setCaretFromPoint(x * density - view.input.getLeft(), y * density - view.input.getTop());
  }

  @Override
  public void applyStyle(Host view, String payload) {
    view.input.applyStyle(payload);
  }

  @Override
  public void replaceContent(Host view, String payload, int start, int end) {
    view.input.replaceContent(payload, start, end);
  }

  @Override
  public void flushEdits(Host view, int requestId) {
    view.input.flushEdits(requestId);
  }
}
