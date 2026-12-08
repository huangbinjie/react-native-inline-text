package com.inline_text;

import android.graphics.Path;
import android.graphics.Region;
import android.text.Layout;
import android.text.Spanned;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.widget.TextView;
import com.inline_text.InlineTextFormat.Annotation;
import java.util.function.Consumer;
import org.json.JSONObject;

final class InlineTextLinkGesture extends GestureDetector {
  InlineTextLinkGesture(TextView view, Consumer<JSONObject> listener) {
    super(view.getContext(), new SimpleOnGestureListener() {
      @Override
      public boolean onDown(MotionEvent event) {
        return linkAt(view, event) != null;
      }

      @Override
      public boolean onSingleTapUp(MotionEvent event) {
        JSONObject link = linkAt(view, event);
        if (link == null) return false;
        listener.accept(link);
        return true;
      }
    });
  }

  private static JSONObject linkAt(TextView view, MotionEvent event) {
    if (!(view.getText() instanceof Spanned text)) return null;
    Layout layout = view.getLayout();
    if (layout == null) return null;
    float x = event.getX() - view.getTotalPaddingLeft() + view.getScrollX();
    float y = event.getY() - view.getTotalPaddingTop() + view.getScrollY();
    if (y < 0 || y >= layout.getHeight() || x < 0 || x >= layout.getWidth()) return null;

    int line = layout.getLineForVertical((int) y);
    int lineStart = layout.getLineStart(line);
    int maxLines = view.getMaxLines();
    if (maxLines > 0 && line >= maxLines) return null;
    int lineEnd = layout.getLineVisibleEnd(line);
    if (layout.getEllipsisCount(line) > 0) lineEnd = Math.min(lineEnd, lineStart + layout.getEllipsisStart(line));
    Path path = new Path();
    Region clip = new Region(0, layout.getLineTop(line), layout.getWidth(), layout.getLineBottom(line));
    Region region = new Region();
    for (Annotation annotation : text.getSpans(lineStart, lineEnd, Annotation.class)) {
      if (!"link".equals(annotation.kind)) continue;
      int start = Math.max(lineStart, text.getSpanStart(annotation));
      int end = Math.min(lineEnd, text.getSpanEnd(annotation));
      if (start >= end) continue;
      layout.getSelectionPath(start, end, path);
      region.setPath(path, clip);
      if (region.contains((int) x, (int) y)) return annotation.link(text);
    }
    return null;
  }
}
