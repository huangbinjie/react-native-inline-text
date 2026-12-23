// huangbinjie <7148809+huangbinjie@users.noreply.github.com> · 2026-12-23 · Detached block preview.
package com.inline_text;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.RenderNode;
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
    view.recording = null;
    view.bitmap = null;
    view.invalidate();
  }

  static final class Snapshot extends View {
    int sourceTag;
    RenderNode recording;
    Bitmap bitmap;

    Snapshot(ThemedReactContext context) { super(context); }

    @Override protected void onDraw(Canvas canvas) {
      if (sourceTag == 0) return;
      // Record once. The source may leave the tree during the drop animation.
      if (Build.VERSION.SDK_INT >= 29 && canvas.isHardwareAccelerated()) {
        if (recording == null || !recording.hasDisplayList()) {
          View source = getRootView().findViewById(sourceTag);
          if (source == null || !source.isLaidOut()) return;
          recording = new RenderNode("block");
          recording.setPosition(0, 0, source.getWidth(), source.getHeight());
          source.draw(recording.beginRecording());
          recording.endRecording();
        }
        canvas.drawRenderNode(recording);
      } else {
        if (bitmap == null) {
          View source = getRootView().findViewById(sourceTag);
          if (source == null || source.getWidth() == 0 || source.getHeight() == 0) return;
          bitmap = Bitmap.createBitmap(source.getWidth(), source.getHeight(), Bitmap.Config.ARGB_8888);
          source.draw(new Canvas(bitmap));
        }
        canvas.drawBitmap(bitmap, 0, 0, null);
      }
    }
  }
}
