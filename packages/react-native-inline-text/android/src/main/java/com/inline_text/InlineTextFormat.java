package com.inline_text;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.os.Build;
import android.text.Layout;
import android.text.Spannable;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextPaint;
import android.text.style.LineHeightSpan;
import android.text.style.MetricAffectingSpan;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class InlineTextFormat {
  private static final Set<String> BOOLEAN_KEYS =
      new HashSet<>(Arrays.asList("bold", "italic", "underline", "strikethrough", "superscript", "subscript"));
  private static final List<String> STYLE_KEYS = Arrays.asList(
      "bold", "italic", "underline", "strikethrough", "superscript", "subscript",
      "color", "backgroundColor", "fontSize", "fontFamily", "fontWeight", "letterSpacing");

  private static final Map<String, Object> BASE = new LinkedHashMap<>();

  static {
    BASE.put("fontSize", 16d);
    for (String key : BOOLEAN_KEYS) BASE.put(key, false);
  }

  record Range(int start, int end) {
    boolean empty() {
      return start == end;
    }

    JSONObject json() {
      return jsonObject("start", start, "end", end);
    }
  }

  record Run(Range range, Map<String, Object> style) {}

  static final class Annotation {
    final String id;
    final String kind;

    Annotation(String id, String kind) {
      this.id = id;
      this.kind = kind;
    }

    JSONObject link(Spanned text) {
      return jsonObject("id", id, "range", new Range(text.getSpanStart(this), text.getSpanEnd(this)).json());
    }
  }

  static JSONObject parse(String payload) {
    if (payload == null || payload.isEmpty()) return null;
    try {
      return new JSONObject(payload);
    } catch (JSONException exception) {
      return null;
    }
  }

  static JSONObject jsonObject(Object... fields) {
    JSONObject object = new JSONObject();
    try {
      for (int i = 0; i < fields.length; i += 2) object.put((String) fields[i], fields[i + 1]);
    } catch (JSONException exception) {
      throw new IllegalArgumentException(exception);
    }
    return object;
  }

  static Range readRange(JSONObject object, CharSequence text) {
    if (object == null || !(object.opt("start") instanceof Number start)
        || !(object.opt("end") instanceof Number end)
        || start.doubleValue() != start.intValue() || end.doubleValue() != end.intValue()) {
      return null;
    }
    return validRange(start.intValue(), end.intValue(), text);
  }

  static Range validRange(int start, int end, CharSequence text) {
    if (start < 0 || end < start || end > text.length()) return null;
    if (boundary(text, start) != start || boundary(text, end) != end) return null;
    return new Range(start, end);
  }

  static int boundary(CharSequence text, int offset) {
    return offset > 0 && offset < text.length() && Character.isLowSurrogate(text.charAt(offset))
        && Character.isHighSurrogate(text.charAt(offset - 1)) ? offset - 1 : offset;
  }

  static Map<String, Object> readStyle(JSONObject object, boolean clear, boolean defaults) {
    if (object == null) return null;
    Map<String, Object> style = new LinkedHashMap<>();
    var keys = object.keys();
    while (keys.hasNext()) {
      String key = keys.next();
      Object value = object.opt(key);
      if (!(STYLE_KEYS.contains(key) || (defaults && ("lineHeight".equals(key) || "textAlign".equals(key))))) {
        return null;
      }
      if (clear && value == JSONObject.NULL) {
        style.put(key, value);
        continue;
      }
      if (BOOLEAN_KEYS.contains(key)) {
        if (!(value instanceof Boolean)) return null;
      } else {
        switch (key) {
          case "fontSize", "lineHeight", "letterSpacing" -> {
            if (!(value instanceof Number number) || !Double.isFinite(number.doubleValue())
                || (!"letterSpacing".equals(key) && number.doubleValue() <= 0)) return null;
            value = number.doubleValue();
          }
          case "color", "backgroundColor" -> {
            if (!(value instanceof String color) || !color.matches("#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?")) return null;
          }
          case "fontFamily" -> {
            if (!(value instanceof String family) || family.trim().isEmpty()) return null;
          }
          case "fontWeight" -> {
            if (!(value instanceof String weight) || !weight.matches("normal|bold|[1-9]00")) return null;
          }
          case "textAlign" -> {
            if (!(value instanceof String align) || !Arrays.asList("auto", "left", "center", "right", "justify").contains(align)) {
              return null;
            }
          }
          default -> throw new AssertionError(key);
        }
      }
      style.put(key, value);
    }
    return style;
  }

  static Map<String, Object> patch(Map<String, Object> style, Map<String, Object> changes) {
    Map<String, Object> result = new LinkedHashMap<>(style);
    changes.forEach((key, value) -> {
      if (value == JSONObject.NULL) result.remove(key);
      else result.put(key, value);
    });
    return result;
  }

  static SpannableStringBuilder decode(String payload, InlineTextFormat format) {
    JSONObject document = parse(payload);
    if (document == null || !(document.opt("text") instanceof String content)
        || !(document.opt("styles") instanceof JSONArray styleList)) return null;

    SpannableStringBuilder text = new SpannableStringBuilder(content);
    int previousEnd = 0;
    for (int i = 0; i < styleList.length(); i++) {
      JSONObject item = styleList.optJSONObject(i);
      if (item == null) return null;
      Range range = readRange(item.optJSONObject("range"), text);
      Map<String, Object> style = readStyle(item.optJSONObject("style"), false, false);
      if (range == null || range.empty() || range.start < previousEnd || style == null) return null;
      format.setSpan(text, range, style);
      previousEnd = range.end;
    }
    if (document.has("annotations")) {
      JSONArray annotations = document.optJSONArray("annotations");
      if (annotations == null) return null;
      for (int i = 0; i < annotations.length(); i++) {
        JSONObject item = annotations.optJSONObject(i);
        if (item == null) return null;
        Range range = readRange(item.optJSONObject("range"), text);
        if (range == null || range.empty() || !(item.opt("id") instanceof String id)
            || !(item.opt("kind") instanceof String kind)
            || (!"atomic".equals(kind) && !"link".equals(kind) && !"identity".equals(kind))) return null;
        for (Annotation existing : text.getSpans(range.start, range.end, Annotation.class)) {
          if (kind.equals(existing.kind)) return null;
        }
        text.setSpan(new Annotation(id, kind), range.start, range.end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        joinAnnotations(text, range.start);
        joinAnnotations(text, range.end);
      }
    }
    return text;
  }

  static void joinAnnotations(Spannable text, int boundary) {
    Annotation[] adjacent = text.getSpans(boundary, boundary, Annotation.class);
    for (Annotation left : adjacent) {
      if (text.getSpanEnd(left) != boundary) continue;
      for (Annotation right : adjacent) {
        if (text.getSpanStart(right) == boundary && left.kind.equals(right.kind)
            && left.id.equals(right.id)) {
          text.setSpan(left, text.getSpanStart(left), text.getSpanEnd(right), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
          text.removeSpan(right);
          break;
        }
      }
    }
  }

  static JSONObject encode(Spanned text, Range range) {
    JSONArray styles = new JSONArray();
    for (Run run : runs(text, range)) {
      if (run.style.isEmpty()) continue;
      Range relative = new Range(run.range.start - range.start, run.range.end - range.start);
      styles.put(jsonObject("range", relative.json(), "style", new JSONObject(run.style)));
    }
    JSONArray annotations = new JSONArray();
    for (Annotation annotation : text.getSpans(range.start, range.end, Annotation.class)) {
      int start = Math.max(range.start, text.getSpanStart(annotation));
      int end = Math.min(range.end, text.getSpanEnd(annotation));
      if (start >= end) continue;
      annotations.put(jsonObject(
          "id", annotation.id, "kind", annotation.kind,
          "range", new Range(start - range.start, end - range.start).json()));
    }
    String value = text.subSequence(range.start, range.end).toString();
    if (annotations.length() == 0) return jsonObject("text", value, "styles", styles);
    return jsonObject("text", value, "styles", styles, "annotations", annotations);
  }

  static Range snap(Spanned text, Range range) {
    int start = range.start;
    int end = range.end;
    for (Annotation annotation : text.getSpans(start, end, Annotation.class)) {
      if (!"atomic".equals(annotation.kind)) continue;
      int tokenStart = text.getSpanStart(annotation);
      int tokenEnd = text.getSpanEnd(annotation);
      if (range.empty() && tokenStart < start && end < tokenEnd) {
        int nearest = start - tokenStart <= tokenEnd - end ? tokenStart : tokenEnd;
        return new Range(nearest, nearest);
      }
      if (tokenStart < end && start < tokenEnd) {
        start = Math.min(start, tokenStart);
        end = Math.max(end, tokenEnd);
      }
    }
    return new Range(start, end);
  }

  static Map<String, Object> styleAt(Spanned text, int offset) {
    if (offset < 0 || offset >= text.length()) return Collections.emptyMap();
    StyleSpan[] spans = text.getSpans(offset, offset + 1, StyleSpan.class);
    return spans.length == 0 ? Collections.emptyMap() : spans[0].style;
  }

  static List<Run> runs(Spanned text, Range range) {
    List<Run> runs = new ArrayList<>();
    for (int start = range.start; start < range.end;) {
      int end = text.nextSpanTransition(start, range.end, StyleSpan.class);
      var style = styleAt(text, start);
      if (!runs.isEmpty() && runs.get(runs.size() - 1).style.equals(style)) {
        Run before = runs.remove(runs.size() - 1);
        runs.add(new Run(new Range(before.range.start, end), style));
      } else {
        runs.add(new Run(new Range(start, end), style));
      }
      start = end;
    }
    return runs;
  }

  private final TextView view;
  private Path backgroundPath;
  private Paint backgroundPaint;
  private final Map<String, Object> defaults;
  private final int defaultColor;
  private final int lineHeight;

  InlineTextFormat(TextView view, int defaultColor, String payload) {
    this.view = view;
    this.defaultColor = defaultColor;
    Map<String, Object> requested = readStyle(parse(payload), false, true);
    defaults = requested == null ? BASE : patch(BASE, requested);
    lineHeight = (int) Math.ceil(pixels(view.getContext(), (double) defaults.getOrDefault("lineHeight", 0d)));
  }

  int minimumHeight() {
    return lineHeight;
  }

  void updateView() {
    float size = (float) (double) defaults.get("fontSize");
    view.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
    view.setTextColor(defaults.containsKey("color") ? rgba((String) defaults.get("color")) : defaultColor);
    view.setTypeface(typeface(defaults, view.getContext()));
    view.setLetterSpacing((float) ((double) defaults.getOrDefault("letterSpacing", 0d) / size));
    int horizontal = switch ((String) defaults.getOrDefault("textAlign", "auto")) {
      case "center" -> Gravity.CENTER_HORIZONTAL;
      case "right" -> Gravity.RIGHT;
      case "left", "justify" -> Gravity.LEFT;
      default -> Gravity.START;
    };
    view.setGravity(Gravity.TOP | horizontal);
    if (Build.VERSION.SDK_INT >= 26) {
      view.setJustificationMode("justify".equals(defaults.get("textAlign"))
          ? android.text.Layout.JUSTIFICATION_MODE_INTER_WORD : android.text.Layout.JUSTIFICATION_MODE_NONE);
    }
  }

  void refresh(Spannable text) {
    List<Run> current = runs(text, new Range(0, text.length()));
    for (StyleSpan span : text.getSpans(0, text.length(), StyleSpan.class)) text.removeSpan(span);
    for (Run run : current) setSpan(text, run.range, run.style);
    for (ExactLineHeight span : text.getSpans(0, text.length(), ExactLineHeight.class)) text.removeSpan(span);
    ensureLineHeight(text);
  }

  void ensureLineHeight(Spannable text) {
    if (lineHeight > 0 && text.length() > 0 && text.getSpans(0, text.length(), ExactLineHeight.class).length == 0) {
      text.setSpan(new ExactLineHeight(lineHeight), 0, text.length(), Spanned.SPAN_INCLUSIVE_INCLUSIVE);
    }
  }

  private void setSpan(Spannable text, Range range, Map<String, Object> style) {
    // Base decorations and backgrounds also need a span over unstyled characters.
    boolean decorateDefaults = Boolean.TRUE.equals(defaults.get("underline"))
        || Boolean.TRUE.equals(defaults.get("strikethrough"))
        || Boolean.TRUE.equals(defaults.get("superscript"))
        || Boolean.TRUE.equals(defaults.get("subscript")) || defaults.containsKey("backgroundColor");
    if (!range.empty() && (!style.isEmpty() || decorateDefaults)) {
      text.setSpan(new StyleSpan(style, patch(defaults, style), view, defaultColor),
          range.start, range.end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
    }
  }

  void setStyle(Spannable text, Range range, Map<String, Object> style) {
    if (range.empty()) return;
    int start = range.start;
    int end = range.end;
    int nearbyStart = Math.max(0, start - 1);
    int nearbyEnd = Math.min(text.length(), end + 1);
    for (StyleSpan span : text.getSpans(nearbyStart, nearbyEnd, StyleSpan.class)) {
      int oldStart = text.getSpanStart(span);
      int oldEnd = text.getSpanEnd(span);
      if (oldEnd < start || oldStart > end) continue;
      if (span.style.equals(style)) {
        start = Math.min(oldStart, start);
        end = Math.max(oldEnd, end);
        text.removeSpan(span);
      } else if (oldStart < end && start < oldEnd) {
        text.removeSpan(span);
        if (oldStart < start) setSpan(text, new Range(oldStart, start), span.style);
        if (end < oldEnd) setSpan(text, new Range(end, oldEnd), span.style);
      }
    }
    setSpan(text, new Range(start, end), style);
  }

  JSONObject selectionState(Spanned text, Range selection, Map<String, Object> typingStyle) {
    Map<String, Object> first = selection.empty() ? typingStyle : styleAt(text, selection.start);
    List<Run> runs = selection.empty() ? Collections.emptyList() : runs(text, selection);
    JSONObject state = new JSONObject();
    for (String key : STYLE_KEYS) {
      Object firstValue = first.getOrDefault(key, defaults.getOrDefault(key, JSONObject.NULL));
      boolean mixed = false;
      for (Run run : runs) {
        Object other = run.style.getOrDefault(key, defaults.getOrDefault(key, JSONObject.NULL));
        if (firstValue.equals(other)) continue;
        if (firstValue instanceof String color && other instanceof String next
            && ("color".equals(key) || "backgroundColor".equals(key)) && rgba(color) == rgba(next)) continue;
        mixed = true;
        break;
      }
      try {
        state.put(key, mixed ? jsonObject("kind", "mixed") : jsonObject("kind", "uniform", "value", firstValue));
      } catch (JSONException exception) {
        throw new IllegalArgumentException(exception);
      }
    }
    return jsonObject("selection", selection.json(), "styles", state);
  }

  private static int rgba(String color) {
    long value = Long.parseLong(color.substring(1), 16);
    return color.length() == 7 ? ((int) value | 0xff000000) : (int) ((value >>> 8) | (value << 24));
  }

  private static float pixels(Context context, double size) {
    return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, (float) size, context.getResources().getDisplayMetrics());
  }

  private static Typeface typeface(Map<String, Object> style, Context context) {
    String family = (String) style.getOrDefault("fontFamily", "sans-serif");
    String weight = (String) style.getOrDefault("fontWeight", "normal");
    int requestedWeight = switch (weight) {
      case "normal" -> 400;
      case "bold" -> 700;
      default -> Integer.parseInt(weight);
    };
    if (Boolean.TRUE.equals(style.get("bold"))) requestedWeight = Math.max(requestedWeight, 700);
    int slant = Boolean.TRUE.equals(style.get("italic")) ? Typeface.ITALIC : Typeface.NORMAL;
    return com.facebook.react.common.assets.ReactFontManager.getInstance()
        .getTypeface(family, slant, requestedWeight, context.getAssets());
  }

  // EditText draws the cursor before glyphs, so a TextPaint background would cover it.
  // Use the layout's selection geometry for aligned and bidirectional text.
  void drawInputBackgrounds(Spanned text, Canvas canvas, int selectionColor) {
    var layout = view.getLayout();
    if (layout == null) return;
    for (StyleSpan span : text.getSpans(0, text.length(), StyleSpan.class)) {
      if (span.background != 0) {
        drawRange(canvas, layout, text.getSpanStart(span), text.getSpanEnd(span), span.background);
      }
    }
    int start = view.getSelectionStart();
    int end = view.getSelectionEnd();
    if (start >= 0 && end >= 0 && start != end && (view.isFocused() || view.isPressed())) {
      drawRange(canvas, layout, Math.min(start, end), Math.max(start, end), selectionColor);
    }
  }

  private void drawRange(Canvas canvas, Layout layout, int start, int end, int color) {
    if (backgroundPath == null) {
      backgroundPath = new Path();
      backgroundPaint = new Paint();
    }
    backgroundPaint.setColor(color);
    for (int line = layout.getLineForOffset(start); start < end; line++) {
      int limit = Math.min(end, layout.getLineEnd(line));
      layout.getSelectionPath(start, limit, backgroundPath);
      // A line-end offset belongs to the next line, so the selection includes both margins.
      canvas.save();
      canvas.clipRect(layout.getLineLeft(line), layout.getLineTop(line),
          layout.getLineRight(line), layout.getLineBottom(line));
      canvas.drawPath(backgroundPath, backgroundPaint);
      canvas.restore();
      start = limit;
    }
  }

  private static final class StyleSpan extends MetricAffectingSpan {
    final Map<String, Object> style;
    final Typeface font;
    final float fontSize;
    final float letterSpacing;
    final int color;
    final int background;
    final boolean input;
    final boolean underline;
    final boolean strike;
    final int script;

    StyleSpan(Map<String, Object> style, Map<String, Object> effective, TextView view, int defaultColor) {
      Context context = view.getContext();
      this.style = style;
      font = typeface(effective, context);
      double size = (double) effective.get("fontSize");
      fontSize = pixels(context, size);
      letterSpacing = (float) ((double) effective.getOrDefault("letterSpacing", 0d) / size);
      color = effective.containsKey("color") ? rgba((String) effective.get("color")) : defaultColor;
      background = effective.containsKey("backgroundColor") ? rgba((String) effective.get("backgroundColor")) : 0;
      input = view instanceof InlineTextInput;
      underline = Boolean.TRUE.equals(effective.get("underline"));
      strike = Boolean.TRUE.equals(effective.get("strikethrough"));
      script = Boolean.TRUE.equals(effective.get("superscript")) ? -1
          : Boolean.TRUE.equals(effective.get("subscript")) ? 1 : 0;
    }

    @Override
    public void updateMeasureState(TextPaint paint) {
      paint.setTypeface(font);
      paint.setTextSize(script == 0 ? fontSize : fontSize * 0.75f);
      paint.setLetterSpacing(letterSpacing);
      paint.baselineShift = Math.round(script * fontSize * 0.3f);
    }

    @Override
    public void updateDrawState(TextPaint paint) {
      updateMeasureState(paint);
      paint.setColor(color);
      paint.bgColor = input ? 0 : background;
      paint.setUnderlineText(underline);
      paint.setStrikeThruText(strike);
    }
  }

  private record ExactLineHeight(int height) implements LineHeightSpan {
    @Override
    public void chooseHeight(CharSequence text, int start, int end, int spanStart, int lineTop, Paint.FontMetricsInt fm) {
      int extra = height - (fm.descent - fm.ascent);
      fm.ascent -= extra / 2;
      fm.descent += extra - extra / 2;
      fm.top = fm.ascent;
      fm.bottom = fm.descent;
    }
  }
}
