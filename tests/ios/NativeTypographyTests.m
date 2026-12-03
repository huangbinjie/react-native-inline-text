#import "RNITTextStorage.h"
#import "RNITTextView.h"
#import <CoreText/CoreText.h>

static UIFont *Font(NSDictionary *attributes) {
  return attributes[NSFontAttributeName];
}

static CGFloat Weight(UIFont *font) {
  NSDictionary *traits = CFBridgingRelease(CTFontCopyTraits((__bridge CTFontRef)font));
  return [traits[(__bridge NSString *)kCTFontWeightTrait] doubleValue];
}

static void CheckScriptUnderlines(NSString *script, BOOL scriptFirst, BOOL wraps, void (*check)(BOOL, const char *)) {
  const size_t width = wraps ? 150 : 200, height = 120;
  RNITTextView *view = [[RNITTextView alloc] initWithFrame:CGRectMake(0, 0, width, height)];
  view.scrollEnabled = NO;
  NSDictionary *defaults = RNITDefaultStyle(@{@"fontSize": @30, @"lineHeight": @43, @"color": @"#000000"});
  NSDictionary *normal = @{@"color": @"#D10B52", @"bold": @YES, @"italic": @YES, @"underline": @YES, @"strikethrough": @YES};
  NSMutableDictionary *shifted = [normal mutableCopy];
  shifted[script] = @YES;
  NSString *value = wraps ? @"HHHHHH HHHHHH" : scriptFirst ? @"ggHHHHHH" : @"HHHHHH";
  NSUInteger prefix = scriptFirst ? 2 : 0;
  NSMutableAttributedString *text = [[NSMutableAttributedString alloc] initWithString:value
      attributes:RNITAttributes(defaults, @{})];
  for (NSUInteger word = prefix; word < text.length; word += 7) {
    RNITSetStyle(text, NSMakeRange(word, 6), defaults, normal);
    RNITSetStyle(text, NSMakeRange(word + (scriptFirst ? 0 : 2), 2), defaults, shifted);
  }
  NSMutableAttributedString *withoutUnderline = [text mutableCopy];
  [withoutUnderline removeAttribute:NSUnderlineStyleAttributeName range:NSMakeRange(0, text.length)];
  NSLayoutManager *layout = view.layoutManager;
  NSTextContainer *container = view.textContainer;

  // Compare two renders so the underline can inherit the same color as the glyphs.
  CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGContextRef renders[2];
  for (int pass = 0; pass < 2; ++pass) {
    view.attributedText = pass == 0 ? withoutUnderline : text;
    [view layoutIfNeeded];
    [layout ensureLayoutForTextContainer:container];
    CGContextRef context = renders[pass] = CGBitmapContextCreate(NULL, width, height, 8, width * 4, space,
        kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big);
    CGContextSetRGBFillColor(context, 1, 1, 1, 1);
    CGContextFillRect(context, CGRectMake(0, 0, width, height));
    CGContextTranslateCTM(context, 0, height);
    CGContextScaleCTM(context, 1, -1);
    UIGraphicsPushContext(context);
    [layout drawGlyphsForGlyphRange:[layout glyphRangeForTextContainer:container] atPoint:CGPointZero];
    UIGraphicsPopContext();
  }
  CGColorSpaceRelease(space);

  const uint8_t *glyphInk = CGBitmapContextGetData(renders[0]);
  const uint8_t *underlinedInk = CGBitmapContextGetData(renders[1]);
  for (NSUInteger word = prefix; word < text.length; word += 7) {
    for (NSUInteger run = 0; run < 3; ++run) {
      NSRange glyphs = [layout glyphRangeForCharacterRange:NSMakeRange(word + 2 * run, 2) actualCharacterRange:NULL];
      CGRect bounds = [layout boundingRectForGlyphRange:glyphs inTextContainer:container];
      CGRect line = [layout lineFragmentRectForGlyphAtIndex:glyphs.location effectiveRange:NULL];
      int glyphBottom = -1, underlineTop = -1;
      for (int y = CGRectGetMinY(line); y < CGRectGetMaxY(line) && y < height; ++y) {
        for (int x = ceil(CGRectGetMinX(bounds)) + 2; x < floor(CGRectGetMaxX(bounds)) - 2 && x < width; ++x) {
          size_t greenChannel = 4 * (y * width + x) + 1;
          if (glyphInk[greenChannel] < 130) glyphBottom = y;
          if (underlineTop < 0 && glyphInk[greenChannel] - underlinedInk[greenChannel] > 60) underlineTop = y;
        }
      }
      int gap = underlineTop - glyphBottom;
      NSString *label = [NSString stringWithFormat:@"%@ %@ underline line %lu run %lu follows its glyphs (gap %d)",
          scriptFirst ? @"leading" : @"inner", script, (unsigned long)word / 7, (unsigned long)run, gap];
      check(glyphBottom >= 0 && underlineTop >= 0 && gap >= 1 && gap <= 5, label.UTF8String);
    }
  }
  if (wraps) {
    NSUInteger secondWord = [layout glyphIndexForCharacterAtIndex:7];
    CGRect secondLine = [layout lineFragmentRectForGlyphAtIndex:secondWord effectiveRange:NULL];
    check(CGRectGetMinY(secondLine) > 0, "the script underline sample wraps to a second visual line");
  }
  CGContextRelease(renders[0]);
  CGContextRelease(renders[1]);
}

void RNITRunTypographyTests(void (*check)(BOOL, const char *)) {
  CheckScriptUnderlines(@"superscript", NO, NO, check);
  CheckScriptUnderlines(@"superscript", YES, NO, check);
  CheckScriptUnderlines(@"subscript", YES, NO, check);
  CheckScriptUnderlines(@"subscript", NO, YES, check);

  NSDictionary *style = @{
    @"fontFamily": @"Helvetica Neue", @"fontWeight": @"700", @"italic": @YES,
    @"letterSpacing": @(-0.75), @"superscript": @YES, @"subscript": @NO
  };
  NSDictionary *defaults = RNITDefaultStyle(@{@"fontSize": @20});
  NSDictionary *payload = @{
    @"text": @"xy",
    @"styles": @[@{@"range": RNITEncodeRange(NSMakeRange(1, 1)), @"style": style}]
  };
  NSAttributedString *text = RNITDecodeText(RNITEncodeObject(payload), defaults);
  check([RNITEncodeText(text ?: NSAttributedString.new, NSMakeRange(0, text.length)) isEqual:payload],
        "typography runs round-trip through the document payload");
  check([RNITDecodeStyle(@{@"fontFamily": NSNull.null}, YES) isEqual:@{@"fontFamily": NSNull.null}] &&
        !RNITDecodeStyle(@{@"fontWeight": @"650"}, NO) &&
        !RNITDecodeStyle(@{@"letterSpacing": @YES}, NO) &&
        !RNITDecodeStyle(@{@"lineHeight": @32}, NO),
        "inline typography validates values, clears and paragraph-only properties");

  NSDictionary *attributes = RNITAttributes(defaults, style);
  UIFont *font = Font(attributes);
  check([font.fontName isEqualToString:@"HelveticaNeue-BoldItalic"],
        "custom family resolves its bold italic face");
  check(fabs(font.pointSize - 14.4) < 0.1 &&
        fabs([attributes[NSBaselineOffsetAttributeName] doubleValue] - 6.8) < 0.1,
        "superscript uses Pear font scale and positive baseline shift");
  check([attributes[NSKernAttributeName] isEqual:@(-0.75)],
        "negative letter spacing becomes glyph kerning");

  attributes = RNITAttributes(defaults, @{
    @"fontFamily": @"UnavailableFaceForTest", @"fontWeight": @"900", @"italic": @YES,
    @"subscript": @YES
  });
  font = Font(attributes);
  check((font.fontDescriptor.symbolicTraits & UIFontDescriptorTraitItalic) != 0 &&
        fabs(Weight(font) - Weight([UIFont systemFontOfSize:14.4 weight:UIFontWeightBlack])) < 0.05,
        "missing family falls back to the requested italic system weight");
  check(fabs(font.pointSize - 14.4) < 0.1 &&
        fabs([attributes[NSBaselineOffsetAttributeName] doubleValue] + 3.6) < 0.1,
        "subscript uses Pear font scale and negative baseline shift");

  defaults = RNITDefaultStyle(@{@"fontFamily": @"HelveticaNeue-Italic", @"superscript": @YES,
                                @"fontWeight": @"900", @"letterSpacing": @2});
  attributes = RNITAttributes(defaults, @{@"superscript": @NO, @"fontWeight": @"normal", @"letterSpacing": @0});
  check([Font(attributes).fontName isEqualToString:@"HelveticaNeue-Italic"] &&
        [Font(attributes).fontName isEqual:Font(RNITAttributes(
            RNITDefaultStyle(nil), @{@"fontFamily": @"HelveticaNeue-Italic"})).fontName],
        "explicit PostScript face keeps its italic trait and accepts a weight override");
  check(Font(attributes).pointSize == 16 && !attributes[NSBaselineOffsetAttributeName] &&
        [attributes[NSKernAttributeName] isEqual:@0],
        "explicit false and zero override inherited script and kerning");
  NSDictionary *cleared = RNITStyleByApplyingPatch(@{@"superscript": @NO}, @{@"superscript": NSNull.null});
  check(Font(RNITAttributes(defaults, cleared)).pointSize < 16,
        "clearing a script override restores inheritance");
  NSDictionary *selection = RNITSelectionState(text, NSMakeRange(0, text.length),
      RNITDefaultStyle(@{@"letterSpacing": @0}), @{});
  check([selection[@"styles"][@"letterSpacing"][@"kind"] isEqual:@"mixed"] &&
        [selection[@"styles"][@"superscript"][@"kind"] isEqual:@"mixed"],
        "selection state reports mixed typography");

  NSDictionary *paragraph = @{@"fontSize": @16, @"lineHeight": @36, @"textAlign": @"center"};
  check([RNITDecodeDefaultStyle(paragraph) isEqual:paragraph] &&
        !RNITDecodeDefaultStyle(@{@"lineHeight": @0}) &&
        !RNITDecodeDefaultStyle(@{@"textAlign": @"middle"}),
        "paragraph defaults accept positive line height and known alignments");
  defaults = RNITDefaultStyle(RNITDecodeDefaultStyle(paragraph));
  RNITTextView *view = [[RNITTextView alloc] initWithFrame:CGRectMake(0, 0, 200, 200)];
  view.scrollEnabled = NO;
  view.preferredLineHeight = 36;
  view.attributedText = [[NSAttributedString alloc] initWithString:@"XX\nX" attributes:RNITAttributes(defaults, @{})];
  NSLayoutManager *layout = view.layoutManager;
  [layout ensureLayoutForTextContainer:view.textContainer];
  CGRect first = [layout lineFragmentUsedRectForGlyphAtIndex:0 effectiveRange:NULL];
  CGRect second = [layout lineFragmentUsedRectForGlyphAtIndex:3 effectiveRange:NULL];
  check(first.origin.x > 80 && fabs(CGRectGetMinY(second) - CGRectGetMinY(first) - 36) < 1,
        "TextKit centers text horizontally and advances each line by the target line height");

  CGFloat baseline = [layout locationForGlyphAtIndex:0].y;
  CGFloat offset = [[view.attributedText attribute:NSBaselineOffsetAttributeName atIndex:0 effectiveRange:NULL] doubleValue];
  UIFont *lineFont = [view.attributedText attribute:NSFontAttributeName atIndex:0 effectiveRange:NULL];
  CGFloat fontCenter = baseline - offset - (lineFont.ascender + lineFont.descender) / 2;
  check(fabs(fontCenter - 18) < 2, "added line height centers glyphs vertically");

  NSMutableAttributedString *mixed = [view.attributedText mutableCopy];
  RNITSetStyle(mixed, NSMakeRange(0, 1), defaults, @{@"fontSize": @50});
  view.attributedText = mixed;
  [layout ensureLayoutForTextContainer:view.textContainer];
  first = [layout lineFragmentRectForGlyphAtIndex:0 effectiveRange:NULL];
  second = [layout lineFragmentRectForGlyphAtIndex:3 effectiveRange:NULL];
  check(first.size.height >= 55 && fabs(second.size.height - 36) < 1,
        "oversized fonts can grow their own line without changing the following line");
  check(fabs([layout locationForGlyphAtIndex:0].y - [layout locationForGlyphAtIndex:1].y) < 0.5,
        "mixed font sizes share a baseline on the same visual line");

  view.attributedText = [[NSAttributedString alloc] initWithString:@"X\n" attributes:RNITAttributes(defaults, @{})];
  [layout ensureLayoutForTextContainer:view.textContainer];
  check(fabs(CGRectGetHeight(layout.extraLineFragmentRect) - 36) < 1,
        "the line after a terminal newline keeps the configured line height");
  view.typingAttributes = RNITAttributes(defaults, @{});
  CGRect caret = [view caretRectForPosition:view.endOfDocument];
  check(fabs(CGRectGetHeight(caret) - 36) < 1 &&
        fabs(CGRectGetMinY(caret) - CGRectGetMinY(layout.extraLineFragmentRect)) < 1,
        "caret occupies the configured trailing line instead of the entire input");
  view.attributedText = [[NSAttributedString alloc] initWithString:@""];
  view.typingAttributes = RNITAttributes(defaults, @{});
  caret = [view caretRectForPosition:view.beginningOfDocument];
  check(fabs(CGRectGetHeight(caret) - 36) < 1 && CGRectGetMinY(caret) == 0,
        "empty input uses the same configured caret height");
}
