package com.inline_text;

import android.content.Context;
import android.text.Layout;
import android.widget.FrameLayout;
import android.widget.TextView;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

abstract class InlineTextHost extends FrameLayout {
  private final Runnable heightUpdate = this::publishHeight;
  private int previousHeight = -1;

  InlineTextHost(Context context) {
    super(context);
  }

  abstract TextView textView();
  abstract int minimumContentHeight();

  void contentSizeChanged() {
    removeCallbacks(heightUpdate);
    post(heightUpdate);
  }

  @Override
  protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
    super.onLayout(changed, left, top, right, bottom);
    publishHeight();
  }

  private void publishHeight() {
    Layout layout = textView().getLayout();
    if (getId() == NO_ID || getWidth() <= getPaddingLeft() + getPaddingRight() || layout == null) return;
    int maxLines = textView().getMaxLines();
    int textHeight = maxLines > 0 && maxLines < layout.getLineCount()
        ? layout.getLineTop(maxLines) : layout.getHeight();
    int height = Math.max(textHeight, minimumContentHeight()) + getPaddingTop() + getPaddingBottom();
    if (height == previousHeight) return;
    WritableMap data = Arguments.createMap();
    data.putDouble("height", height / (double) getResources().getDisplayMetrics().density);
    if (dispatch("topContentHeight", data)) previousHeight = height;
  }

  void publish(String name, JSONObject payload) {
    if (getId() == NO_ID) return;
    WritableMap data = Arguments.createMap();
    data.putString("payload", payload.toString());
    dispatch(name, data);
  }

  private boolean dispatch(String name, WritableMap data) {
    if (getId() == NO_ID) return false;
    ReactContext context = UIManagerHelper.getReactContext(this);
    EventDispatcher dispatcher = UIManagerHelper.getEventDispatcherForReactTag(context, getId());
    if (dispatcher == null) return false;
    dispatcher.dispatchEvent(new InlineEvent(UIManagerHelper.getSurfaceId(this), getId(), name, data));
    return true;
  }

  static Map<String, Object> directEvents(String... names) {
    Map<String, Object> events = new HashMap<>();
    for (String name : names) {
      events.put("top" + name, Collections.singletonMap("registrationName", "on" + name));
    }
    return events;
  }

  private static final class InlineEvent extends Event<InlineEvent> {
    private final String name;
    private final WritableMap data;

    InlineEvent(int surfaceId, int tag, String name, WritableMap data) {
      super(surfaceId, tag);
      this.name = name;
      this.data = data;
    }

    @Override
    public String getEventName() {
      return name;
    }

    @Override
    public boolean canCoalesce() {
      return false;
    }

    @Override
    public WritableMap getEventData() {
      return data;
    }
  }
}
