package com.inline_text;

import static org.junit.Assert.*;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import androidx.test.filters.SdkSuppress;
import android.os.Bundle;
import android.text.TextPaint;
import android.text.style.MetricAffectingSpan;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.TextView;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.junit.Test;

public final class InlineTextInputTest {
  @Test
  public void singleLineKeepsLongTextOnOneRowAndFlattensPastedBreaks() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"\",\"styles\":[]}");
      InlineTextInput view = fixture.input;
      view.setSingleLineMode(true);
      view.interceptStructuralKeys = true;
      view.setLayoutParams(new ViewGroup.LayoutParams(100, 300));
      view.measure(View.MeasureSpec.makeMeasureSpec(100, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(300, View.MeasureSpec.EXACTLY));
      view.layout(0, 0, 100, 300);
      InputConnection connection = fixture.connection();
      connection.commitText("First line \r\n  second line", 1);
      assertEquals("First line second line", view.getText().toString());
      assertEquals(1, view.getLayout().getLineCount());
      connection.commitText("\n", 1);
      assertEquals("First line second line", view.getText().toString());
      assertEquals("Enter", fixture.events.get(fixture.events.size() - 1).optString("key"));
    });
  }

  @Test
  @SdkSuppress(minSdkVersion = 29)
  public void emptyLineKeepsItsHeightAcrossFirstInputAndDeletion() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"\",\"styles\":[]}", "{\"fontSize\":16,\"lineHeight\":23}");
      InlineTextInput view = fixture.input;
      view.setLayoutParams(new ViewGroup.LayoutParams(600, 400));
      view.requestFocus();
      view.measure(View.MeasureSpec.makeMeasureSpec(600, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY));
      view.layout(0, 0, 600, 400);
      int height = view.minimumContentHeight();
      assertTrue(height > 0);
      assertCursorHeight(view, height);
      InputConnection connection = fixture.connection();
      connection.commitText("a", 1);
      assertEquals("a", view.getText().toString());
      assertCursorHeight(view, height);
      connection.deleteSurroundingText(1, 0);
      assertEquals("", view.getText().toString());
      assertCursorHeight(view, height);
    });
  }

  private static void assertCursorHeight(InlineTextInput view, int expected) {
    Drawable cursor = view.getTextCursorDrawable();
    int bottom = view.getLayout().getLineBottom(0);
    cursor.setBounds(0, -2, 3, bottom + 3);
    assertEquals(expected + 5, cursor.getBounds().height());
  }

  @Test
  public void nativeSelectAllCoversInlineBackgroundAcrossWrappedLines() {
    onUi(() -> {
      InlineTextInput view = new Fixture("{\"text\":\"word word\",\"styles\":[]}",
          "{\"textAlign\":\"center\",\"backgroundColor\":\"#ffffff\"}").input;
      int width = (int) Math.ceil(view.getPaint().measureText("word") * 1.6);
      view.setLayoutParams(new ViewGroup.LayoutParams(width, 400));
      view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY));
      view.layout(0, 0, width, 400);
      view.requestFocus();
      view.setSelectionTint(Color.BLUE);
      view.selectAll();
      Bitmap bitmap = Bitmap.createBitmap(width, 400, Bitmap.Config.ARGB_8888);
      view.draw(new Canvas(bitmap));
      assertEquals(2, view.getLayout().getLineCount());
      for (int line = 0; line < 2; line++) {
        int y = view.getLayout().getLineTop(line) + 1;
        assertEquals(0xffadadff, bitmap.getPixel(width / 2, y));
        // The native selection extends from the first line to the start of the next.
        assertEquals(line == 0 ? Color.TRANSPARENT : 0x520000ff, bitmap.getPixel(1, y));
        assertEquals(line == 0 ? 0x520000ff : Color.TRANSPARENT, bitmap.getPixel(width - 2, y));
      }
    });
  }

  @Test
  public void inlineBackgroundAtSoftWrapLeavesBothMarginsClear() {
    onUi(() -> {
      InlineTextInput view = new Fixture("{\"text\":\"word word\",\"styles\":["
          + "{\"range\":{\"start\":0,\"end\":5},\"style\":{\"backgroundColor\":\"#ff0000\"}}]}",
          "{\"textAlign\":\"center\"}").input;
      int width = (int) Math.ceil(view.getPaint().measureText("word") * 1.6);
      view.setLayoutParams(new ViewGroup.LayoutParams(width, 400));
      view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY));
      view.layout(0, 0, width, 400);
      var layout = view.getLayout();
      assertEquals(5, layout.getLineStart(1));
      Bitmap bitmap = Bitmap.createBitmap(width, 400, Bitmap.Config.ARGB_8888);
      view.draw(new Canvas(bitmap));
      assertEquals(Color.RED, bitmap.getPixel(width / 2, 1));
      assertEquals(Color.TRANSPARENT, bitmap.getPixel(width - 2, 1));
      assertEquals(Color.TRANSPARENT, bitmap.getPixel(1, layout.getLineTop(1) + 1));
    });
  }

  @Test
  public void opaqueInlineBackgroundIsPaintedBeforeTheNativeCaret() {
    onUi(() -> {
      InlineTextInput view = new Fixture("{\"text\":\"a   b\",\"styles\":["
          + "{\"range\":{\"start\":1,\"end\":4},\"style\":{\"backgroundColor\":\"#ff0000\"}}]}").input;
      view.setLayoutParams(new ViewGroup.LayoutParams(600, 200));
      view.measure(View.MeasureSpec.makeMeasureSpec(600, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(200, View.MeasureSpec.EXACTLY));
      view.layout(0, 0, 600, 200);
      view.requestFocus();
      view.select(2, 2);
      Bitmap bitmap = Bitmap.createBitmap(600, 200, Bitmap.Config.ARGB_8888);
      view.draw(new Canvas(bitmap));
      int x = Math.round(view.getLayout().getPrimaryHorizontal(3));
      int y = view.getLayout().getLineBottom(0) / 2;
      assertEquals(Color.RED, bitmap.getPixel(x, y));
      // Android draws the caret before the glyph pass. That pass must not fill over it.
      TextPaint paint = new TextPaint();
      for (MetricAffectingSpan span : view.getText().getSpans(2, 3, MetricAffectingSpan.class)) {
        span.updateDrawState(paint);
      }
      assertEquals(Color.TRANSPARENT, paint.bgColor);

      view.setSelectionTint(Color.BLUE);
      view.select(1, 3);
      view.draw(new Canvas(bitmap));
      int inside = Math.round(view.getLayout().getPrimaryHorizontal(2));
      int outside = Math.round((view.getLayout().getPrimaryHorizontal(4) + x) / 2);
      assertEquals(0xffad0052, bitmap.getPixel(inside, y));
      assertEquals(Color.RED, bitmap.getPixel(outside, y));
      view.selectAll();
      view.draw(new Canvas(bitmap));
      assertEquals(0xffad0052, bitmap.getPixel(outside, y));
    });
  }

  @Test
  public void compositionPublishesOneUtf16EditBeforeFlush() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"a😀b\",\"styles\":[]}");
      fixture.input.select(3, 3);
      fixture.input.applyStyle("{\"patch\":{\"bold\":true}}");
      InputConnection ime = fixture.connection();
      ime.setComposingText("n", 1);
      ime.setComposingText("ni", 1);
      assertEquals(0, fixture.events.size());

      ime.commitText("你", 1);
      fixture.input.flushEdits(8);
      assertEquals(2, fixture.events.size());
      JSONObject replacement = fixture.events.get(0).optJSONObject("edit");
      assertEquals("replace", replacement.optString("kind"));
      assertRange(replacement.optJSONObject("range"), 3, 3);
      JSONObject inserted = replacement.optJSONObject("inserted");
      assertEquals("你", inserted.optString("text"));
      assertTrue(inserted.optJSONArray("styles").optJSONObject(0).optJSONObject("style").optBoolean("bold"));
      assertEquals(8, fixture.events.get(1).optInt("flushId"));
    });
  }

  @Test
  public void replacingContentDiscardsCompositionAndAcknowledgesAnnotations() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"initial\",\"styles\":[]}");
      fixture.connection().setComposingText("marked", 1);
      fixture.input.replaceContent(
          "{\"text\":\"😀token\\n\",\"styles\":[],\"annotations\":["
              + "{\"id\":\"token-id\",\"kind\":\"atomic\",\"range\":{\"start\":2,\"end\":7}}]}", 5, 5);
      assertEquals(1, fixture.events.size());
      JSONObject acknowledgement = fixture.events.get(0);
      assertEquals("😀token\n", acknowledgement.optJSONObject("content").optString("text"));
      assertEquals("token-id", acknowledgement.optJSONObject("content").optJSONArray("annotations")
          .optJSONObject(0).optString("id"));
      assertRange(acknowledgement.optJSONObject("selection"), 7, 7);
    });
  }

  @Test
  public void deletesTheWholeAtomicRangeFromTheImeAndHardware() {
    onUi(() -> {
      String document = "{\"text\":\"a😀tokenz\",\"styles\":[],\"annotations\":["
          + "{\"id\":\"token-id\",\"kind\":\"atomic\",\"range\":{\"start\":1,\"end\":8}}]}";
      Fixture fixture = new Fixture(document);
      fixture.input.select(8, 8);
      fixture.connection().deleteSurroundingTextInCodePoints(1, 0);
      fixture.input.flushEdits(1);
      assertEquals("az", fixture.input.getText().toString());
      assertRange(fixture.events.get(0).optJSONObject("edit").optJSONObject("range"), 1, 8);

      fixture.input.replaceContent(document, 1, 1);
      fixture.input.onKeyDown(KeyEvent.KEYCODE_FORWARD_DEL, new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_FORWARD_DEL));
      fixture.input.flushEdits(2);
      assertEquals("az", fixture.input.getText().toString());
      assertRange(fixture.events.get(3).optJSONObject("edit").optJSONObject("range"), 1, 8);
    });
  }

  @Test
  public void routesSoftKeyboardEnterAndOnlyBoundaryBackspaceToTheHost() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"ab\",\"styles\":[]}");
      fixture.input.interceptStructuralKeys = true;
      fixture.input.select(2, 2);
      InputConnection ime = fixture.connection();
      ime.deleteSurroundingText(1, 0);
      fixture.input.flushEdits(1);
      assertEquals("a", fixture.input.getText().toString());

      ime.commitText("\n", 1);
      assertEquals("Enter", fixture.events.get(2).optString("key"));
      assertRange(fixture.events.get(2).optJSONObject("selection"), 1, 1);
      fixture.input.select(0, 0);
      ime.deleteSurroundingText(1, 0);
      assertEquals("Backspace", fixture.events.get(3).optString("key"));
      assertEquals("a", fixture.input.getText().toString());
    });
  }

  @Test
  public void placingTheCaretFromAPointFocusesTheInput() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"hello world\",\"styles\":[]}");
      InlineTextInput view = fixture.input;
      view.setLayoutParams(new ViewGroup.LayoutParams(400, 200));
      view.measure(View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(200, View.MeasureSpec.EXACTLY));
      view.layout(0, 0, 400, 200);
      assertFalse(view.isFocused());

      float x = view.getLayout().getPrimaryHorizontal(6);
      float y = view.getLayout().getLineBottom(0) / 2f;
      view.setCaretFromPoint(x, y);
      assertTrue(view.isFocused());
      assertEquals(6, view.getSelectionStart());
      assertEquals(6, view.getSelectionEnd());
    });
  }

  @Test
  public void linkHitTestingUsesGlyphBoundsAndHonorsParagraphHeight() {
    onUi(() -> {
      Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
      TextView view = new TextView(context);
      view.setIncludeFontPadding(false);
      InlineTextFormat format = new InlineTextFormat(view, view.getCurrentTextColor(),
          "{\"lineHeight\":24,\"textAlign\":\"right\"}");
      format.updateView();
      var content = InlineTextFormat.decode(
          "{\"text\":\"outside\\nlink\\n\",\"styles\":[],\"annotations\":["
              + "{\"id\":\"booking\",\"kind\":\"link\",\"range\":{\"start\":8,\"end\":12}}]}", format);
      format.refresh(content);
      view.setText(content, TextView.BufferType.SPANNABLE);
      view.measure(View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(500, View.MeasureSpec.EXACTLY));
      view.layout(0, 0, 400, 500);
      assertEquals(3, view.getLayout().getLineCount());
      assertEquals(format.minimumHeight(), view.getLayout().getLineBottom(1) - view.getLayout().getLineTop(1));

      List<JSONObject> links = new ArrayList<>();
      InlineTextLinkGesture gesture = new InlineTextLinkGesture(view, links::add);
      float y = (view.getLayout().getLineTop(1) + view.getLayout().getLineBottom(1)) / 2f;
      float x = (view.getLayout().getLineLeft(1) + view.getLayout().getLineRight(1)) / 2f;
      tap(gesture, 5, y);
      assertTrue(links.isEmpty());
      tap(gesture, x, y);
      assertEquals(1, links.size());
      assertEquals("booking", links.get(0).optString("id"));
      assertRange(links.get(0).optJSONObject("range"), 8, 12);
    });
  }

  @Test
  public void rejectsOverlappingAnnotationsOfTheSameKind() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"initial\",\"styles\":[]}");
      fixture.input.replaceContent(
          "{\"text\":\"token\",\"styles\":[],\"annotations\":["
              + "{\"id\":\"a\",\"kind\":\"atomic\",\"range\":{\"start\":0,\"end\":3}},"
              + "{\"id\":\"b\",\"kind\":\"atomic\",\"range\":{\"start\":2,\"end\":5}}]}", 0, 0);
      assertEquals("initial", fixture.input.getText().toString());
      assertTrue(fixture.events.isEmpty());
      fixture.input.replaceContent(
          "{\"text\":\"token\",\"styles\":[],\"annotations\":["
              + "{\"id\":\"a\",\"kind\":\"atomic\",\"range\":{\"start\":0,\"end\":3}},"
              + "{\"id\":\"b\",\"kind\":\"link\",\"range\":{\"start\":2,\"end\":5}}]}", 0, 0);
      assertEquals("token", fixture.input.getText().toString());
      assertEquals(2, fixture.events.get(0).optJSONObject("content").optJSONArray("annotations").length());
    });
  }

  @Test
  public void identitySurvivesCompositionInsideItsRangeButExcludesEndpointInsertion() {
    onUi(() -> {
      String document = "{\"text\":\"abcd\",\"styles\":[],\"annotations\":["
          + "{\"id\":\"wrapper\",\"kind\":\"identity\",\"range\":{\"start\":1,\"end\":3}},"
          + "{\"id\":\"link\",\"kind\":\"link\",\"range\":{\"start\":0,\"end\":2}}]}";
      Fixture fixture = new Fixture("{\"text\":\"initial\",\"styles\":[]}");
      fixture.input.replaceContent(document, 2, 2);
      JSONObject restored = fixture.events.get(0).optJSONObject("content");
      assertEquals("abcd", restored.optString("text"));
      assertEquals(2, restored.optJSONArray("annotations").length());
      assertEquals(2, fixture.input.getSelectionStart());
      fixture.events.clear();

      InputConnection ime = fixture.connection();
      ime.setComposingText("n", 1);
      ime.setComposingText("ni", 1);
      assertTrue(fixture.events.isEmpty());
      ime.commitText("你", 1);
      fixture.input.flushEdits(1);
      JSONObject edit = fixture.events.get(0).optJSONObject("edit");
      assertRange(edit.optJSONObject("range"), 2, 2);
      JSONObject inserted = edit.optJSONObject("inserted");
      assertEquals("你", inserted.optString("text"));
      assertEquals(1, inserted.optJSONArray("annotations").length());
      JSONObject annotation = inserted.optJSONArray("annotations").optJSONObject(0);
      assertEquals("identity", annotation.optString("kind"));
      assertEquals("wrapper", annotation.optString("id"));
      assertRange(annotation.optJSONObject("range"), 0, 1);

      fixture.input.select(4, 4);
      ime.commitText("!", 1);
      fixture.input.flushEdits(2);
      JSONObject endpointEdit = fixture.events.get(2).optJSONObject("edit");
      assertRange(endpointEdit.optJSONObject("range"), 4, 4);
      assertFalse(endpointEdit.optJSONObject("inserted").has("annotations"));
    });
  }

  @Test
  public void adjacentPiecesOfTheSameTokenDeleteAsOneRange() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"xyz\",\"styles\":[],\"annotations\":["
          + "{\"id\":\"same\",\"kind\":\"atomic\",\"range\":{\"start\":1,\"end\":2}},"
          + "{\"id\":\"same\",\"kind\":\"atomic\",\"range\":{\"start\":0,\"end\":1}}]}");
      fixture.input.select(1, 1);
      assertEquals(0, fixture.input.getSelectionStart());
      fixture.input.select(2, 2);
      fixture.connection().deleteSurroundingText(1, 0);
      fixture.input.flushEdits(1);
      assertEquals("z", fixture.input.getText().toString());
      assertRange(fixture.events.get(0).optJSONObject("edit").optJSONObject("range"), 0, 2);
    });
  }

  @Test
  public void systemAccessibilityCannotEditAReadOnlyInput() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"initial\",\"styles\":[]}");
      fixture.input.setEditable(false);
      Bundle arguments = new Bundle();
      arguments.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, "replacement");
      assertFalse(fixture.input.performAccessibilityAction(AccessibilityNodeInfo.ACTION_SET_TEXT, arguments));
      assertEquals("initial", fixture.input.getText().toString());
    });
  }

  @Test
  public void sameTextReplacementPublishesItsNewStyle() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"ab\",\"styles\":["
          + "{\"range\":{\"start\":0,\"end\":1},\"style\":{\"bold\":true}},"
          + "{\"range\":{\"start\":1,\"end\":2},\"style\":{\"italic\":true}}]}");
      fixture.input.select(0, 2);
      fixture.connection().commitText("ab", 1);
      fixture.input.flushEdits(1);
      JSONObject replacement = fixture.events.get(0).optJSONObject("edit");
      assertRange(replacement.optJSONObject("range"), 0, 2);
      JSONObject inserted = replacement.optJSONObject("inserted");
      assertEquals("ab", inserted.optString("text"));
      assertEquals(1, inserted.optJSONArray("styles").length());
      JSONObject run = inserted.optJSONArray("styles").optJSONObject(0);
      assertRange(run.optJSONObject("range"), 0, 2);
      assertTrue(run.optJSONObject("style").optBoolean("bold"));
    });
  }

  @Test
  public void legacyImeDeletesWholeSurrogatePairs() {
    onUi(() -> {
      Fixture fixture = new Fixture("{\"text\":\"a😀b\",\"styles\":[]}");
      fixture.input.select(3, 3);
      fixture.connection().deleteSurroundingText(1, 0);
      fixture.input.flushEdits(1);
      assertEquals("ab", fixture.input.getText().toString());
      assertRange(fixture.events.get(0).optJSONObject("edit").optJSONObject("range"), 1, 3);
    });
  }

  private static void tap(InlineTextLinkGesture gesture, float x, float y) {
    long time = android.os.SystemClock.uptimeMillis();
    MotionEvent down = MotionEvent.obtain(time, time, MotionEvent.ACTION_DOWN, x, y, 0);
    MotionEvent up = MotionEvent.obtain(time, time + 20, MotionEvent.ACTION_UP, x, y, 0);
    gesture.onTouchEvent(down);
    gesture.onTouchEvent(up);
    down.recycle();
    up.recycle();
  }

  private static void assertRange(JSONObject range, int start, int end) {
    assertEquals(start, range.optInt("start", -1));
    assertEquals(end, range.optInt("end", -1));
  }

  private static void onUi(Runnable action) {
    AtomicReference<Throwable> failure = new AtomicReference<>();
    InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
      try {
        action.run();
      } catch (Throwable error) {
        failure.set(error);
      }
    });
    if (failure.get() != null) throw new AssertionError(failure.get());
  }

  private static final class Fixture {
    final List<JSONObject> events = new ArrayList<>();
    final InlineTextInput input;

    Fixture(String document) { this(document, null); }

    Fixture(String document, String defaults) {
      Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
      input = new InlineTextInput(context, new InlineTextInput.Events() {
        @Override public void document(JSONObject event) { events.add(event); }
        @Override public void selection(JSONObject event) {}
        @Override public void contentSizeChanged() {}
      });
      input.updateProps(document, defaults);
    }

    InputConnection connection() {
      return input.onCreateInputConnection(new EditorInfo());
    }
  }
}
