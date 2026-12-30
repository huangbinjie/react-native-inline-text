#import "FabricTestShim.h"
#import "RNITTextStorage.h"
#import "RNITTextView.h"
#include <vector>

using namespace facebook::react;

extern Class<RCTComponentViewProtocol> RNITTextInputCls(void);
extern Class<RCTComponentViewProtocol> RNITTextCls(void);
extern "C" void RNITRunTypographyTests(void (*check)(BOOL, const char *));

@interface RCTViewComponentView (InputCommands)
- (void)setSelection:(NSInteger)start end:(NSInteger)end;
- (void)setCaretFromPoint:(float)x y:(float)y;
- (void)flushEdits:(NSInteger)requestId;
- (void)applyStyle:(NSString *)payload;
- (void)replaceContent:(NSString *)payload start:(NSInteger)start end:(NSInteger)end;
@end

@interface RNITTextView (PasteTests)
- (void)pasteFromPasteboard:(UIPasteboard *)pasteboard;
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
  NSMutableArray *inputEvents = NSMutableArray.array;
  NSMutableArray *selections = NSMutableArray.array;
  _documentEvents = events;
  _inputEvents = inputEvents;
  _selectionEvents = selections;
  std::shared_ptr<EventEmitter> emitter;
  if (self.class == RNITTextCls()) {
    emitter = std::make_shared<RNITTextEventEmitter>();
  } else {
    emitter = std::make_shared<RNITTextInputEventEmitter>();
  }
  emitter->captureDocument = [events, inputEvents](const std::string &payload) {
    NSDictionary *data = RNITDecodeObject([NSString stringWithUTF8String:payload.c_str()]);
    [inputEvents addObject:data];
    if (data[@"edit"] || data[@"content"]) [events addObject:data];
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

static void TestAnnotations(void) {
  NSDictionary *link = @{@"id": @"bookmark", @"kind": @"link", @"range": Range(1, 3)};
  NSDictionary *token = @{@"id": @"variable", @"kind": @"atomic", @"range": Range(2, 4)};
  NSDictionary *identity = @{@"id": @"container", @"kind": @"identity", @"range": Range(1, 4)};
  NSMutableDictionary *content = [Content(@"abcd", @[]) mutableCopy];
  content[@"annotations"] = @[link, token, identity];
  NSDictionary *defaults = RNITDefaultStyle(nil);
  NSMutableAttributedString *native = [RNITDecodeText(RNITEncodeObject(content), defaults) mutableCopy];
  Check(native && [RNITEncodeText(native, NSMakeRange(0, 4)) isEqual:content],
        "link, atomic and passive identities round-trip through attributed text");
  RNITSetStyle(native, NSMakeRange(1, 2), defaults, @{@"italic": @YES});
  Check(native && [RNITEncodeText(native, NSMakeRange(0, 4))[@"annotations"] isEqual:@[link, token, identity]],
        "formatting maintains overlapping annotations");
  content[@"annotations"] = @[link, @{@"id": @"other", @"kind": @"link", @"range": Range(2, 4)}];
  Check(!RNITDecodeText(RNITEncodeObject(content), defaults), "overlapping annotations of the same kind are rejected");
}

static void TestReadOnlyComponent(void) {
  RCTViewComponentView *component = [[(Class)RNITTextCls() alloc] initWithFrame:CGRectMake(0, 0, 160, 120)];
  auto props = std::make_shared<RNITTextProps>();
  NSMutableDictionary *content = [Content(@"Link and text\nHidden", @[Span(1, 3, @{@"bold": @YES})]) mutableCopy];
  content[@"annotations"] = @[@{@"id": @"unique-id", @"kind": @"link", @"range": Range(0, 4)}];
  props->content = RNITEncodeObject(content).UTF8String;
  props->defaultTextStyle = "{\"lineHeight\":28}";
  props->numberOfLines = 1;
  [component updateProps:props oldProps:nullptr];
  RNITTextView *textView = (RNITTextView *)component.contentView;
  [textView layoutIfNeeded];
  NSLayoutManager *layout = textView.layoutManager;
  [layout ensureLayoutForTextContainer:textView.textContainer];
  CGRect first = [layout boundingRectForGlyphRange:NSMakeRange(0, 1) inTextContainer:textView.textContainer];
  NSUInteger glyphCount = [layout glyphRangeForTextContainer:textView.textContainer].length;
  Check(!textView.editable && textView.textContainer.maximumNumberOfLines == 1 && glyphCount < textView.text.length,
        "read-only component applies its line limit");
  NSDictionary *link = [textView linkAtPoint:CGPointMake(CGRectGetMidX(first), CGRectGetMidY(first))];
  if (link) textView.onLinkPress(link);
  Check([component.inputEvents.lastObject isEqual:@{@"id": @"unique-id", @"range": Range(0, 4)}] &&
        ![textView linkAtPoint:CGPointMake(155, 100)], "read-only hit testing reports the exact rendered link identity");
  UIAccessibilityCustomAction *action = textView.accessibilityCustomActions.firstObject;
  Check([action.name isEqual:@"Link"] && action.actionHandler && action.actionHandler(action) &&
        [component.inputEvents.lastObject isEqual:link], "read-only link can be activated as an accessibility action");
}

static void TestSingleLineInput(void) {
  RNITTextView *view = [[RNITTextView alloc] initWithFrame:CGRectMake(0, 0, 80, 60)];
  view.singleLine = YES;
  __block BOOL submitted = NO;
  view.onStructuralKey = ^(NSString *key, BOOL shifted) { submitted = [key isEqual:@"Enter"]; };
  UIPasteboard *clipboard = [UIPasteboard pasteboardWithUniqueName];
  clipboard.string = @" First line \r\n second line ";
  [view pasteFromPasteboard:clipboard];
  [UIPasteboard removePasteboardWithName:clipboard.name];
  [view insertText:@"\n"];
  Check(submitted && [view.text isEqual:@"First line second line"], "single-line paste and Return");
  Check(view.textContainer.maximumNumberOfLines == 1 && !view.textContainer.widthTracksTextView,
        "single-line input uses a horizontally scrolling text container");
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

- (void)testHostInputActions {
  RNITTextView *input = [self mount:Content(@"AB", @[])];
  Check([self.component.inputEvents.lastObject[@"focus"] isEqual:@YES], "focused native input reports focus");
  auto props = std::make_shared<RNITTextInputProps>();
  props->interceptStructuralKeys = true;
  props->interceptHtmlPaste = true;
  props->spellCheck = false;
  props->scrollEnabled = false;
  [self.component updateProps:props oldProps:nullptr];
  Check(input.spellCheckingType == UITextSpellCheckingTypeNo &&
        input.autocorrectionType == UITextAutocorrectionTypeNo && !input.scrollEnabled,
        "App input can disable spelling, correction, and inner scrolling");
  [input insertText:@"\n"];
  Check([self.component.inputEvents.lastObject[@"key"] isEqual:@"Enter"] && [input.text isEqual:@"AB"],
        "structural Return reports the action without mutating the paragraph");
  [input deleteBackward];
  Check([self.component.inputEvents.lastObject[@"key"] isEqual:@"Backspace"],
        "Backspace at the start reports an action even without a text edit");
  [input layoutIfNeeded];
  CGRect end = [input caretRectForPosition:input.endOfDocument];
  [input resignFirstResponder];
  [self.component setCaretFromPoint:CGRectGetMidX(end) y:CGRectGetMidY(end)];
  Check(input.isFirstResponder && input.selectedRange.location == 2, "point focus places the caret at the tapped end");
  [input insertText:@"x"];
  [self.component flushEdits:123];
  NSArray *stream = self.component.inputEvents;
  Check([stream.lastObject[@"flushId"] isEqual:@123] && stream.count >= 2 &&
        [stream[stream.count - 2][@"edit"][@"inserted"][@"text"] isEqual:@"x"],
        "flush acknowledges only after emitting the pending text edit");
  UIPasteboard *clipboard = [UIPasteboard pasteboardWithUniqueName];
  clipboard.items = @[@{@"public.html": [@"<b>old</b>" dataUsingEncoding:NSUTF8StringEncoding],
                       @"public.utf8-plain-text": @"old"}];
  [input pasteFromPasteboard:clipboard];
  [UIPasteboard removePasteboardWithName:clipboard.name];
  NSDictionary *paste = self.component.inputEvents.lastObject;
  Check([paste[@"html"] isEqual:@"<b>old</b>"] && [paste[@"selection"] isEqual:Range(3, 3)] &&
        [input.text isEqual:@"ABx"], "rich paste sends HTML and the selection without inserting it twice");
}

- (void)testAtomicEditing {
  NSDictionary *token = @{@"id": @"name", @"kind": @"atomic", @"range": Range(1, 7)};
  NSMutableDictionary *content = [Content(@"A[name]B", @[Span(2, 5, @{@"bold": @YES})]) mutableCopy];
  content[@"annotations"] = @[token];
  RNITTextView *input = [self mount:content];
  [self.component setSelection:3 end:3];
  Check(NSEqualRanges(input.selectedRange, NSMakeRange(1, 0)), "caret snaps outside an atomic range");
  [self.component setSelection:7 end:7];
  [input deleteBackward];
  [self.component flushEdits:124];
  NSDictionary *edit = self.component.documentEvents.lastObject[@"edit"];
  Check([input.text isEqual:@"AB"] && [edit[@"range"] isEqual:Range(1, 7)],
        "Backspace deletes the complete token and emits its exact range");
  [self.component replaceContent:RNITEncodeObject(content) start:3 end:8];
  Check(NSEqualRanges(input.selectedRange, NSMakeRange(1, 7)), "partial token selection expands to an atomic boundary");
}

- (void)testLinkIdentityAfterDisjointEdits {
  NSMutableDictionary *initial = [Content(@"aaa", @[]) mutableCopy];
  initial[@"annotations"] = @[@{@"id": @"bookmark", @"kind": @"link", @"range": Range(1, 2)}];
  RNITTextView *input = [self mount:initial];
  input.selectedRange = NSMakeRange(1, 0);
  [input deleteBackward];
  input.selectedRange = NSMakeRange(2, 0);
  [input deleteBackward];
  [self.component flushEdits:125];
  NSDictionary *survived = self.component.documentEvents.lastObject[@"edit"][@"inserted"];
  Check([survived[@"annotations"] isEqual:@[@{@"id": @"bookmark", @"kind": @"link", @"range": Range(0, 1)}]],
        "coalesced deletes retain the untouched bookmark identity");

  input = [self mount:initial];
  [self.component setSelection:0 end:3];
  [input insertText:@"a"];
  [self.component flushEdits:126];
  NSDictionary *overwritten = self.component.documentEvents.lastObject[@"edit"][@"inserted"];
  Check([overwritten isEqual:Content(@"a", @[])], "overwriting the same visible text removes the old bookmark");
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
  NSMutableDictionary *original = [MixedStyles(@"ab") mutableCopy];
  original[@"annotations"] = @[@{@"id": @"wrapper", @"kind": @"identity", @"range": Range(0, 2)}];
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
  TestAnnotations();
  TestReadOnlyComponent();
  RNITRunTypographyTests(Check);
  TestSingleLineInput();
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
  [self testHostInputActions];
  [self testAtomicEditing];
  [self testLinkIdentityAfterDisjointEdits];
  [self testCaretColor];
  return YES;
}
@end

int main(int argc, char **argv) {
  @autoreleasepool {
    return UIApplicationMain(argc, argv, nil, NSStringFromClass(InlineTextTests.class));
  }
}
