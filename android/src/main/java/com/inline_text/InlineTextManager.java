package com.inline_text;

import android.content.Context;
import android.text.SpannableStringBuilder;
import android.text.TextUtils;
import android.widget.TextView;
import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.ViewManagerDelegate;
import com.facebook.react.viewmanagers.RNITTextManagerDelegate;
import com.facebook.react.viewmanagers.RNITTextManagerInterface;
import java.util.Map;
import java.util.Objects;

final class InlineTextManager extends SimpleViewManager<InlineTextManager.Host>
    implements RNITTextManagerInterface<InlineTextManager.Host> {
  private final RNITTextManagerDelegate<Host, InlineTextManager> delegate =
      new RNITTextManagerDelegate<>(this);

  static final class Host extends InlineTextHost {
    private final TextView text;
    private final int originalTextColor;
    private InlineTextFormat format;
    String content;
    String defaults;
    private String displayedContent;
    private String displayedDefaults;

    Host(Context context) {
      super(context);
      text = new TextView(context);
      text.setIncludeFontPadding(false);
      originalTextColor = text.getCurrentTextColor();
      InlineTextLinkGesture links = new InlineTextLinkGesture(text, link -> publish("topLinkPress", link));
      text.setOnTouchListener((view, event) -> links.onTouchEvent(event));
      addView(text, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
    }

    void updateProps() {
      if (format != null && Objects.equals(content, displayedContent)
          && Objects.equals(defaults, displayedDefaults)) return;
      format = new InlineTextFormat(text, originalTextColor, defaults);
      format.updateView();
      SpannableStringBuilder decoded = InlineTextFormat.decode(content, format);
      if (decoded == null) decoded = new SpannableStringBuilder();
      format.refresh(decoded);
      text.setText(decoded, TextView.BufferType.SPANNABLE);
      displayedContent = content;
      displayedDefaults = defaults;
      contentSizeChanged();
    }

    @Override
    TextView textView() {
      return text;
    }

    @Override
    int minimumContentHeight() {
      return format == null ? 0 : format.minimumHeight();
    }
  }

  @Override
  public void setPadding(Host view, int left, int top, int right, int bottom) {
    view.setPadding(left, top, right, bottom);
  }

  @Override
  public String getName() {
    return "RNITText";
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
    return InlineTextHost.directEvents("ContentHeight", "LinkPress");
  }

  @Override
  public void setContent(Host view, String value) {
    view.content = value;
  }

  @Override
  public void setNumberOfLines(Host view, int value) {
    view.text.setMaxLines(value > 0 ? value : Integer.MAX_VALUE);
    view.text.setEllipsize(value > 0 ? TextUtils.TruncateAt.END : null);
    view.contentSizeChanged();
  }

  @Override
  public void setDefaultTextStyle(Host view, String value) {
    view.defaults = value;
  }
}
