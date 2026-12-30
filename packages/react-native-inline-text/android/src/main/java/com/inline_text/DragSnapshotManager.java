// huangbinjie <7148809+huangbinjie@users.noreply.github.com> · 2026-12-23 · Detached block preview.
package com.inline_text;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Picture;
import android.os.Build;
import android.view.View;
import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;

public final class DragSnapshotManager extends SimpleViewManager<DragSnapshotManager.Snapshot> {
  @Override public String getName() { return "RTEDragSnapshotView"; }

  @Override protected Snapshot createViewInstance(ThemedReactContext context) {
    return new Snapshot(context);
  }

  @ReactProp(name = "sourceTag")
  public void setSourceTag(Snapshot view, int tag) {
    view.sourceTag = tag;
    view.bitmap = null;
    view.invalidate();
  }

  static final class Snapshot extends View {
    int sourceTag;
    Bitmap bitmap;

    Snapshot(Context context) { super(context); }

    @Override protected void onDraw(Canvas canvas) {
      if (sourceTag == 0) return;
      if (bitmap == null) {
        View source = getRootView().findViewById(sourceTag);
        if (source == null) return;
        // Reattachment can clear isLaidOut() while the view still has drawable bounds.
        // Freeze pixels, not child RenderNodes that the source can invalidate.
        int width = Math.min(getWidth(), source.getWidth());
        int height = Math.min(getHeight(), source.getHeight());
        if (width == 0 || height == 0) return;
        if (Build.VERSION.SDK_INT >= 28 && canvas.isHardwareAccelerated()) {
          Picture picture = new Picture();
          source.draw(picture.beginRecording(width, height));
          picture.endRecording();
          bitmap = Bitmap.createBitmap(picture);
        } else {
          bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
          source.draw(new Canvas(bitmap));
        }
      }
      canvas.drawBitmap(bitmap, 0, 0, null);
    }
  }
}
