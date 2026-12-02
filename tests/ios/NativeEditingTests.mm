#import "FabricTestShim.h"
#import "RNITTextStorage.h"
#import "RNITTextView.h"
#include <vector>

using namespace facebook::react;

extern Class<RCTComponentViewProtocol> RNITTextInputCls(void);

@interface RCTViewComponentView (InputCommands)
- (void)setSelection:(NSInteger)start end:(NSInteger)end;
- (void)applyStyle:(NSString *)payload;
- (void)replaceContent:(NSString *)payload start:(NSInteger)start end:(NSInteger)end;
@end

@implementation RCTViewComponentView
- (void)setContentView:(UIView *)view {
  _contentView = view;
  view.frame = self.bounds;
  [self addSubview:view];
}

- (void)updateProps:(Props::Shared const &)props oldProps:(Props::Shared const &)oldProps {
  _props = props;
  NSMutableArray *events = NSMutableArray.array;
  NSMutableArray *selections = NSMutableArray.array;
  _documentEvents = events;
  _selectionEvents = selections;
  auto emitter = std::make_shared<RNITTextInputEventEmitter>();
  emitter->captureDocument = [events](const std::string &payload) {
    [events addObject:RNITDecodeObject([NSString stringWithUTF8String:payload.c_str()])];
  };
  emitter->captureSelection = [selections](const std::string &payload) {
    [selections addObject:RNITDecodeObject([NSString stringWithUTF8String:payload.c_str()])];
  };
  _eventEmitter = emitter;
}

- (void)updateLayoutMetrics:(LayoutMetrics const &)layoutMetrics oldLayoutMetrics:(LayoutMetrics const &)oldLayoutMetrics {}
- (void)prepareForRecycle {}
@end

static int checks;
static int failures;
static NSMutableString *report;

static void Check(BOOL passed, const char *name) {
  ++checks;
  failures += !passed;
  [report appendFormat:@"%s %s\n", passed ? "PASS" : "FAIL", name];
}

static void AfterInput(dispatch_block_t block) {
  dispatch_async(dispatch_get_main_queue(), block);
}

static NSDictionary *Range(NSUInteger start, NSUInteger end) {
  return @{@"start": @(start), @"end": @(end)};
}

static NSDictionary *Span(NSUInteger start, NSUInteger end, NSDictionary *style) {
  return @{@"range": Range(start, end), @"style": style};
}

static NSDictionary *Content(NSString *text, NSArray *styles) {
  return @{@"text": text, @"styles": styles};
}

static NSDictionary *Snapshot(RNITTextView *input) {
  return RNITEncodeText(input.textStorage, NSMakeRange(0, input.textStorage.length));
}

static NSDictionary *MixedStyles(NSString *text) {
  return Content(text, @[Span(0, 1, @{@"bold": @YES}), Span(1, 2, @{@"italic": @YES})]);
}

static NSDictionary *Uniform(id value) {
  return @{@"kind": @"uniform", @"value": value};
}

static void CheckSelectionStyle(NSDictionary *defaultStyle, NSDictionary *left, NSDictionary *right,
                                NSString *key, NSDictionary *expected, const char *name) {
  NSDictionary *defaults = RNITDefaultStyle(defaultStyle);
  NSDictionary *content = Content(@"ab", @[Span(0, 1, left), Span(1, 2, right)]);
  NSAttributedString *text = RNITDecodeText(RNITEncodeObject(content), defaults);
  NSDictionary *state = RNITSelectionState(text, NSMakeRange(0, 2), defaults, @{});
  Check([state[@"styles"][key] isEqual:expected], name);
}

static void TestSelectionStyles(void) {
  NSDictionary *mixed = @{@"kind": @"mixed"};
  CheckSelectionStyle(@{}, @{@"color": @"#aa00cc"}, @{@"color": @"#AA00CC"}, @"color", Uniform(@"#aa00cc"),
                      "foreground casing preserves the first value");
  CheckSelectionStyle(@{@"color": @"#1930F2"}, @{}, @{@"color": @"#1930f2FF"}, @"color", Uniform(@"#1930F2"),
                      "inherited RGB matches explicit opaque RGBA");
  CheckSelectionStyle(@{}, @{@"backgroundColor": @"#ffe088FF"}, @{@"backgroundColor": @"#FFE088"},
                      @"backgroundColor", Uniform(@"#ffe088FF"), "equivalent background colors are uniform");
  CheckSelectionStyle(@{}, @{@"backgroundColor": @"#FFE088"}, @{@"backgroundColor": @"#ffe088FE"},
                      @"backgroundColor", mixed, "different alpha values stay mixed");
  CheckSelectionStyle(@{}, @{@"color": @"#224466"}, @{@"color": @"#224467"}, @"color", mixed,
                      "different RGB values stay mixed");
  CheckSelectionStyle(@{}, @{}, @{@"backgroundColor": @"#00000000"}, @"backgroundColor", mixed,
                      "unset background is distinct from explicit transparency");
  CheckSelectionStyle(@{@"bold": @YES}, @{}, @{@"bold": @NO}, @"bold", mixed,
                      "inherited true and explicit false stay mixed");
}

static void TestNaturalLineHeights(void) {
  RNITTextView *view = [[RNITTextView alloc] initWithFrame:CGRectMake(0, 0, 220, 160)];
  view.scrollEnabled = NO;
  __block CGFloat height = 0;
  view.onHeightChange = ^(CGFloat value) { height = value; };
  NSLayoutManager *layout = view.layoutManager;
  NSTextContainer *container = view.textContainer;
  NSDictionary *defaults = RNITDefaultStyle(nil);
  auto load = [&](NSDictionary *content) {
    view.attributedText = RNITDecodeText(RNITEncodeObject(content), defaults);
    [view setNeedsLayout];
    [view layoutIfNeeded];
    [layout ensureLayoutForTextContainer:container];
  };
  auto lineAt = [&](NSUInteger character) {
    NSUInteger glyph = [layout glyphIndexForCharacterAtIndex:character];
    return [layout lineFragmentRectForGlyphAtIndex:glyph effectiveRange:NULL];
  };

  NSString *text = @"A\nB\n";
  load(Content(text, @[Span(2, 3, @{@"fontSize": @32})]));
  CGRect first = lineAt(0);
  CGRect second = lineAt(2);
  CGRect extra = layout.extraLineFragmentRect;
  CGFloat mixedHeight = height;
  Check(CGRectGetHeight(second) > CGRectGetHeight(first) && CGRectGetMinY(second) >= CGRectGetMaxY(first),
        "mixed font sizes use nonoverlapping natural line heights");
  Check(!CGRectIsEmpty(extra) && CGRectGetMinY(extra) >= CGRectGetMaxY(second) &&
        height >= CGRectGetMaxY(extra), "measured height includes the trailing empty line");
  load(Content(text, @[]));
  Check(height > 0 && height < mixedHeight, "content height shrinks when the large inline font is cleared");

  load(Content(@"X WIDE short", @[Span(0, 12, @{@"fontSize": @24})]));
  CGFloat wideHeight = height;
  view.frame = CGRectMake(0, 0, 104, 160);
  [view layoutIfNeeded];
  Check(wideHeight > 0 && height > wideHeight && height >= CGRectGetMaxY(lineAt(8)),
        "narrower wrapping increases measured height enough for the last line");
}

static void TestRenderedHighlight(NSString *text, NSUInteger start, NSUInteger first, NSUInteger second,
                                  NSUInteger blank, const char *paintedLabel, const char *boundsLabel,
                                  UIView *selectionHost = nil) {
  const size_t width = 104;
  const size_t height = 120;
  RNITTextView *view = [[RNITTextView alloc] initWithFrame:CGRectMake(0, 0, width, height)];
  view.scrollEnabled = NO;
  NSDictionary *defaults = RNITDefaultStyle(@{@"fontSize": @24});
  NSDictionary *content = Content(text, @[Span(start, text.length, @{@"backgroundColor": @"#FF000080"})]);
  view.attributedText = RNITDecodeText(RNITEncodeObject(content), defaults);
  [view layoutIfNeeded];

  NSLayoutManager *layout = view.layoutManager;
  NSTextContainer *container = view.textContainer;
  [layout ensureLayoutForTextContainer:container];
  std::vector<uint8_t> pixels(width * height * 4);
  CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGContextRef context = CGBitmapContextCreate(pixels.data(), width, height, 8, width * 4, space,
                                               kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big);
  CGColorSpaceRelease(space);
  CGContextTranslateCTM(context, 0, height);
  CGContextScaleCTM(context, 1, -1);
  auto draw = [&] {
    CGContextSetRGBFillColor(context, 1, 1, 1, 1);
    CGContextFillRect(context, CGRectMake(0, 0, width, height));
    UIGraphicsPushContext(context);
    [layout drawBackgroundForGlyphRange:[layout glyphRangeForTextContainer:container] atPoint:CGPointZero];
    UIGraphicsPopContext();
  };
  draw();

  auto glyphCenter = [&](NSUInteger index) {
    NSRange glyph = [layout glyphRangeForCharacterRange:NSMakeRange(index, 1) actualCharacterRange:NULL];
    CGRect bounds = [layout boundingRectForGlyphRange:glyph inTextContainer:container];
    CGRect line = [layout lineFragmentRectForGlyphAtIndex:glyph.location effectiveRange:NULL];
    return CGPointMake(CGRectGetMidX(bounds), CGRectGetMidY(line));
  };
  auto channelAt = [&](CGPoint point, size_t channel) {
    return pixels[((size_t)point.y * width + (size_t)point.x) * 4 + channel];
  };
  CGPoint firstGlyph = glyphCenter(first);
  CGPoint secondGlyph = glyphCenter(second);
  uint8_t firstGreen = channelAt(firstGlyph, 1);
  uint8_t secondGreen = channelAt(secondGlyph, 1);
  Check(firstGlyph.y < secondGlyph.y && firstGreen >= 110 && firstGreen <= 145 &&
        secondGreen >= 110 && secondGreen <= 145, paintedLabel);

  BOOL clearBounds = channelAt(CGPointMake(width - 4, firstGlyph.y), 1) == 255 &&
                     channelAt(CGPointMake(width - 4, secondGlyph.y), 1) == 255;
  if (start > 0) clearBounds = clearBounds && channelAt(glyphCenter(0), 1) == 255;
  if (blank != NSNotFound) {
    clearBounds = clearBounds && channelAt(CGPointMake(4, glyphCenter(blank).y), 1) == 255;
  }
  Check(clearBounds, boundsLabel);

  if (selectionHost) {
    [selectionHost addSubview:view];
    [view becomeFirstResponder];
    view.tintColor = UIColor.blueColor;
    NSDictionary *opaque = Content(text, @[Span(start, text.length, @{@"backgroundColor": @"#FF0000"})]);
    view.attributedText = RNITDecodeText(RNITEncodeObject(opaque), defaults);
    view.selectedRange = NSMakeRange(start, text.length - start);
    draw();
    Check(view.isFirstResponder && channelAt(firstGlyph, 2) > 60 && channelAt(secondGlyph, 2) > 60,
          "selection tint is visible over an opaque highlight on both lines");
    view.selectedRange = NSMakeRange(start, 0);
    draw();
    Check(channelAt(firstGlyph, 2) == 0 && channelAt(secondGlyph, 2) == 0,
          "clearing selection restores the original wrapped background");
    Check([Snapshot(view) isEqual:opaque], "drawing and selection preserve the logical background span");
    [view resignFirstResponder];
    [view removeFromSuperview];
  }
  CGContextRelease(context);
}

@interface InlineTextTests : UIResponder <UIApplicationDelegate>
@property (nonatomic, strong) UIWindow *window;
@property (nonatomic, strong) RCTViewComponentView *component;
@end

@implementation InlineTextTests
- (RNITTextView *)mount:(NSDictionary *)content {
  return [self mount:content selectionColor:nil];
}

- (RNITTextView *)mount:(NSDictionary *)content selectionColor:(UIColor *)color {
  [self.component removeFromSuperview];
  self.component = [[(Class)RNITTextInputCls() alloc] initWithFrame:CGRectMake(0, 50, 300, 160)];
  [self.window.rootViewController.view addSubview:self.component];
  auto props = std::make_shared<RNITTextInputProps>();
  props->initialContent = RNITEncodeObject(content).UTF8String;
  props->selectionColor = color;
  [self.component updateProps:props oldProps:nullptr];
  RNITTextView *input = (RNITTextView *)self.component.contentView;
  [input becomeFirstResponder];
  return input;
}

- (void)testSelectionTint {
  UIColor *pearBlue = [UIColor colorWithRed:0x33 / 255.0 green:0x79 / 255.0 blue:0xF7 / 255.0 alpha:1];
  RNITTextView *input = [self mount:Content(@"AB", @[]) selectionColor:pearBlue];
  Check(input.isFirstResponder && [input.tintColor isEqual:pearBlue],
        "selectionColor sets the focused UIKit input tint on mount");

  auto previous = std::make_shared<RNITTextInputProps>();
  previous->selectionColor = pearBlue;
  auto next = std::make_shared<RNITTextInputProps>();
  next->selectionColor = UIColor.systemGreenColor;
  [self.component updateProps:next oldProps:previous];
  Check([input.tintColor isEqual:UIColor.systemGreenColor] && [input.text isEqualToString:@"AB"] &&
        self.component.documentEvents.count == 0, "updating selectionColor recolors without editing the document");

  [self.component updateProps:std::make_shared<RNITTextInputProps>() oldProps:next];
  Check([input.tintColor isEqual:input.superview.tintColor], "removing selectionColor restores inherited UIKit tint");
}

- (void)testFontSizeAcrossWhitespace {
  NSArray *neighbors = @[Span(0, 1, @{@"fontSize": @14}), Span(2, 3, @{@"fontSize": @14})];
  for (NSString *whitespace in @[@" ", @"\u00A0", @"\t"]) {
    NSString *text = [NSString stringWithFormat:@"A%@B", whitespace];
    NSDictionary *initial = Content(text, neighbors);
    RNITTextView *input = [self mount:initial];
    NSDictionary *setSize = @{@"fontSize": @24};
    [self.component applyStyle:RNITEncodeObject(@{@"selection": Range(1, 2), @"patch": setSize})];
    NSDictionary *resized = Content(text, @[neighbors[0], Span(1, 2, setSize), neighbors[1]]);
    UIFont *font = [input.textStorage attribute:NSFontAttributeName atIndex:1 effectiveRange:NULL];
    NSDictionary *edit = self.component.documentEvents.firstObject[@"edit"];
    NSString *resizeLabel = [NSString stringWithFormat:@"font size stays on whitespace U+%04X", [whitespace characterAtIndex:0]];
    Check([Snapshot(input) isEqual:resized] && font.pointSize == 24 &&
          [edit isEqual:@{@"kind": @"style", @"range": Range(1, 2), @"patch": setSize}], resizeLabel.UTF8String);

    NSDictionary *clearSize = @{@"fontSize": NSNull.null};
    [self.component applyStyle:RNITEncodeObject(@{@"patch": clearSize})];
    font = [input.textStorage attribute:NSFontAttributeName atIndex:1 effectiveRange:NULL];
    NSString *clearLabel = [NSString stringWithFormat:@"clearing U+%04X size restores the default", [whitespace characterAtIndex:0]];
    Check([Snapshot(input) isEqual:initial] && font.pointSize == 16, clearLabel.UTF8String);
  }
}

- (void)testCaretColor {
  NSDictionary *red = @{@"color": @"#FF0000"};
  NSDictionary *blue = @{@"color": @"#0000FF"};
  NSDictionary *initial = Content(@"AB", @[Span(0, 1, red)]);
  RNITTextView *input = [self mount:initial];
  UIColor *insertionTint = input.tintColor;
  [self.component setSelection:2 end:2];
  [self.component applyStyle:RNITEncodeObject(@{@"patch": blue})];
  Check(self.component.documentEvents.count == 0 && [Snapshot(input) isEqual:initial],
        "caret color leaves existing text and its event history intact");
  Check([self.component.selectionEvents.lastObject[@"styles"][@"color"] isEqual:Uniform(blue[@"color"])] &&
        [input.tintColor isEqual:insertionTint],
        "selection reports the typing color without changing the UIKit caret tint");
  [input insertText:@"x"];
  AfterInput(^{
    NSDictionary *edit = self.component.documentEvents.lastObject[@"edit"];
    NSDictionary *typed = Content(@"ABx", @[Span(0, 1, red), Span(2, 3, blue)]);
    Check([edit[@"inserted"] isEqual:Content(@"x", @[Span(0, 1, blue)])] && [Snapshot(input) isEqual:typed],
          "caret color applies only to the text typed there");

    [self.component setSelection:0 end:0];
    Check([self.component.selectionEvents.lastObject[@"styles"][@"color"] isEqual:Uniform(red[@"color"])],
          "selection reports the color at the moved caret");
    [input insertText:@"y"];
    AfterInput(^{
      NSDictionary *moved = self.component.documentEvents.lastObject[@"edit"];
      Check([moved[@"inserted"] isEqual:Content(@"y", @[Span(0, 1, red)])],
            "moving the caret picks up the new position's color");

      [self.component applyStyle:RNITEncodeObject(@{@"patch": @{@"color": NSNull.null}})];
      Check([self.component.selectionEvents.lastObject[@"styles"][@"color"] isEqual:Uniform(NSNull.null)],
            "selection reports the inherited color after clearing the caret override");
      [input insertText:@"z"];
      AfterInput(^{
        NSDictionary *cleared = self.component.documentEvents.lastObject[@"edit"];
        Check([cleared[@"inserted"] isEqual:Content(@"z", @[])],
              "clearing the caret color restores inherited color on new text");
        [self testNewlineEdits];
      });
    });
  });
}

- (void)testNewlineEdits {
  NSString *separators = @"A\r\n\nB\u2028C\u2029";
  NSDictionary *fixture = Content(separators, @[Span(0, separators.length, @{@"backgroundColor": @"#FF000080"})]);
  RNITTextView *input = [self mount:fixture];
  Check([Snapshot(input) isEqual:fixture], "CRLF, LF, and Unicode separators survive a styled content round trip");

  input = [self mount:Content(@"A🙂B", @[])];
  [self.component setSelection:3 end:3];
  [input insertText:@"\n\n\u2028"];
  AfterInput(^{
    NSDictionary *inserted = self.component.documentEvents.lastObject;
    Check([inserted[@"edit"] isEqual:@{@"kind": @"replace", @"range": Range(3, 3),
                                     @"inserted": Content(@"\n\n\u2028", @[])}] &&
          [inserted[@"selection"] isEqual:Range(6, 6)] && [input.text isEqualToString:@"A🙂\n\n\u2028B"],
          "insertion preserves consecutive breaks and reports UTF-16 range and caret");

    [self.component setSelection:7 end:7];
    [input insertText:@"\n"];
    AfterInput(^{
      [input layoutIfNeeded];
      [input.layoutManager ensureLayoutForTextContainer:input.textContainer];
      CGRect extra = input.layoutManager.extraLineFragmentRect;
      CGRect caret = [input caretRectForPosition:input.endOfDocument];
      NSDictionary *event = self.component.documentEvents.lastObject;
      Check([event[@"selection"] isEqual:Range(8, 8)] && !CGRectIsEmpty(extra) &&
            CGRectGetMidY(caret) >= CGRectGetMinY(extra) && CGRectGetMidY(caret) <= CGRectGetMaxY(extra),
            "Enter at the end moves the caret onto the new empty line");
      [input insertText:@"Z"];
      AfterInput(^{
        NSDictionary *typed = self.component.documentEvents.lastObject[@"edit"];
        Check([input.text isEqualToString:@"A🙂\n\n\u2028B\nZ"] && [typed[@"range"] isEqual:Range(8, 8)],
              "typing after a trailing break keeps the break and uses the new line");
        [self testMarkedInsertion];
      });
    });
  });
}

- (void)testMarkedInsertion {
  RNITTextView *input = [self mount:MixedStyles(@"哈哈")];
  [input setMarkedText:@"ha" selectedRange:NSMakeRange(2, 0)];
  AfterInput(^{
    Check(self.component.documentEvents.count == 0, "uncommitted marked text emits no edit");
    [input setMarkedText:@"哈" selectedRange:NSMakeRange(1, 0)];
    [input unmarkText];
    AfterInput(^{
      NSArray *events = self.component.documentEvents;
      Check(events.count == 1 && [events.firstObject[@"edit"][@"range"] isEqual:Range(0, 0)],
            "IME inserts before identical characters");
      Check([Snapshot(input) isEqual:Content(@"哈哈哈", @[
        Span(0, 2, @{@"bold": @YES}), Span(2, 3, @{@"italic": @YES})
      ])], "IME preserves the adjacent original style");
      [self testUndo];
    });
  });
}

- (void)testUndo {
  NSDictionary *original = MixedStyles(@"ab");
  RNITTextView *input = [self mount:original];
  [self.component setSelection:0 end:2];
  [input insertText:@"x"];
  AfterInput(^{
    [input.undoManager undo];
    AfterInput(^{
      NSDictionary *undo = self.component.documentEvents.lastObject[@"edit"];
      Check([Snapshot(input) isEqual:original] && [undo[@"inserted"] isEqual:original],
            "undo restores both styles in UIKit and the emitted edit");
      [input.undoManager redo];
      AfterInput(^{
        NSDictionary *expected = Content(@"x", @[Span(0, 1, @{@"bold": @YES})]);
        NSDictionary *redo = self.component.documentEvents.lastObject[@"edit"];
        Check([Snapshot(input) isEqual:expected] && [redo[@"inserted"] isEqual:expected],
              "redo preserves the style of the reinserted text");
        [self testRepeatedEdits];
      });
    });
  });
}

- (void)testRepeatedEdits {
  RNITTextView *input = [self mount:MixedStyles(@"哈哈")];
  [input insertText:@"哈"];
  AfterInput(^{
    [input.undoManager undo];
    AfterInput(^{
      [input.undoManager redo];
      AfterInput(^{
        NSArray *ranges = [self.component.documentEvents valueForKeyPath:@"edit.range"];
        Check([ranges isEqual:@[Range(0, 0), Range(0, 1), Range(0, 0)]],
              "insert, undo and redo target the actual repeated character");

        [self.component setSelection:1 end:1];
        [input deleteBackward];
        AfterInput(^{
          NSArray *events = self.component.documentEvents;
          Check(events.count == 4 && [events.lastObject[@"edit"][@"range"] isEqual:Range(0, 1)],
                "backspace removes the actual repeated character");
          [self testCoalescedDeletes];
        });
      });
    });
  });
}

- (void)testCoalescedDeletes {
  RNITTextView *input = [self mount:Content(@"aaaa", @[
    Span(0, 1, @{@"bold": @YES}), Span(1, 2, @{@"underline": @YES}),
    Span(2, 3, @{@"italic": @YES}), Span(3, 4, @{@"strikethrough": @YES})
  ])];
  input.selectedRange = NSMakeRange(2, 0);
  [input deleteBackward];
  input.selectedRange = NSMakeRange(1, 0);
  [input deleteBackward];
  AfterInput(^{
    NSArray *ranges = [self.component.documentEvents valueForKeyPath:@"edit.range"];
    NSDictionary *remaining = Content(@"aa", @[
      Span(0, 1, @{@"italic": @YES}), Span(1, 2, @{@"strikethrough": @YES})
    ]);
    Check([ranges isEqual:@[Range(0, 2)]] && [Snapshot(input) isEqual:remaining],
          "coalesced deletes cover both actual edits and preserve surviving styles");
    [self testSameTextAndCanceledComposition];
  });
}

- (void)testSameTextAndCanceledComposition {
  RNITTextView *input = [self mount:MixedStyles(@"哈哈")];
  [self.component setSelection:0 end:2];
  [input setMarkedText:@"haha" selectedRange:NSMakeRange(4, 0)];
  [input setMarkedText:@"哈哈" selectedRange:NSMakeRange(2, 0)];
  [input unmarkText];
  AfterInput(^{
    NSArray *events = self.component.documentEvents;
    NSDictionary *committed = Snapshot(input);
    Check(events.count == 1 && [events.firstObject[@"edit"][@"range"] isEqual:Range(0, 2)] &&
          [events.firstObject[@"edit"][@"inserted"] isEqual:committed] && [committed[@"text"] isEqual:@"哈哈"],
          "same-text IME replacement reports the committed styles");

    [self.component setSelection:0 end:0];
    [input setMarkedText:@"a" selectedRange:NSMakeRange(1, 0)];
    [input setMarkedText:@"" selectedRange:NSMakeRange(0, 0)];
    [input unmarkText];
    AfterInput(^{
      Check(self.component.documentEvents.count == 1 && [Snapshot(input) isEqual:committed],
            "canceling caret composition emits no edit");
      [self testReset];
    });
  });
}

- (void)testReset {
  RNITTextView *input = [self mount:Content(@"old", @[])];
  [self.component setSelection:1 end:1];
  [input insertText:@"x"];
  BOOL canUndoBefore = input.undoManager.canUndo;
  NSDictionary *replacement = Content(@"new", @[]);
  [self.component replaceContent:RNITEncodeObject(replacement) start:1 end:1];
  Check(canUndoBefore && !input.undoManager.canUndo, "reset clears the old UIKit undo history");
  [input insertText:@"z"];
  AfterInput(^{
    NSArray *events = self.component.documentEvents;
    Check(events.count == 3 &&
          [events[0][@"edit"][@"inserted"] isEqual:Content(@"x", @[])] &&
          [events[1] isEqual:@{@"content": replacement, @"selection": Range(1, 1)}] &&
          [events[2][@"edit"][@"inserted"] isEqual:Content(@"z", @[])],
          "reset acknowledgement is ordered between earlier and later edits");

    [input setMarkedText:@"transient" selectedRange:NSMakeRange(9, 0)];
    NSDictionary *final = Content(@"final", @[]);
    [self.component replaceContent:RNITEncodeObject(final) start:0 end:0];
    AfterInput(^{
      NSArray *updated = self.component.documentEvents;
      Check(updated.count == 4 && [updated.lastObject[@"content"] isEqual:final] &&
            [Snapshot(input) isEqual:final] && !input.markedTextRange,
            "reset discards active composition without committing it");
      [report appendFormat:@"RESULT %d failures in %d checks\n", failures, checks];
      NSString *path = [NSHomeDirectory() stringByAppendingPathComponent:@"Documents/test-results.txt"];
      [report writeToFile:path atomically:YES encoding:NSUTF8StringEncoding error:NULL];
      exit(failures ? EXIT_FAILURE : EXIT_SUCCESS);
    });
  });
}

- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options {
  self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
  self.window.rootViewController = [UIViewController new];
  [self.window makeKeyAndVisible];
  report = NSMutableString.string;
  TestSelectionStyles();
  TestNaturalLineHeights();
  TestRenderedHighlight(@"X WIDE short", 2, 3, 8, NSNotFound,
                        "automatic wraps paint translucent highlight on both lines",
                        "automatic wraps leave unstyled text and unused line width clear",
                        self.window.rootViewController.view);
  TestRenderedHighlight(@"A\n\nB", 0, 0, 3, 2,
                        "explicit line breaks paint translucent highlight on both text lines",
                        "explicit line breaks leave blank lines and unused line width clear");
  TestRenderedHighlight(@"A\u2028\u2028B", 0, 0, 3, 2,
                        "Unicode line separators still highlight the text on both sides",
                        "Unicode line separators leave the blank line clear");
  [self testFontSizeAcrossWhitespace];
  [self testSelectionTint];
  [self testCaretColor];
  return YES;
}
@end

int main(int argc, char **argv) {
  @autoreleasepool {
    return UIApplicationMain(argc, argv, nil, NSStringFromClass(InlineTextTests.class));
  }
}
