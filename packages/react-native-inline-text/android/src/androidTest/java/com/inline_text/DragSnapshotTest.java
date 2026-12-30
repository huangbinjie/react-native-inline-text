// huangbinjie <7148809+huangbinjie@users.noreply.github.com> · 2026-12-30 · Snapshot a sized view before its layout flag settles.
package com.inline_text;

import static org.junit.Assert.assertEquals;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.view.View;
import android.widget.FrameLayout;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;

public final class DragSnapshotTest {
  @Test
  public void capturesSizedSourceEvenWhenLayoutFlagIsFalse() {
    Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
    FrameLayout root = new FrameLayout(context);
    View source = new View(context) {
      @Override public boolean isLaidOut() { return false; }
    };
    source.setId(View.generateViewId());
    source.setBackgroundColor(Color.BLUE);
    root.addView(source);
    source.layout(0, 0, 40, 200);

    DragSnapshotManager.Snapshot preview = new DragSnapshotManager.Snapshot(context);
    root.addView(preview);
    preview.layout(0, 0, 40, 30);
    preview.sourceTag = source.getId();
    Bitmap output = Bitmap.createBitmap(40, 30, Bitmap.Config.ARGB_8888);
    preview.draw(new Canvas(output));
    assertEquals(Color.BLUE, output.getPixel(20, 15));
  }
}
