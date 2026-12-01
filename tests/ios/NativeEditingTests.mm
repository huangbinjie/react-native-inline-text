#import "FabricTestShim.h"
#import "RNITTextStorage.h"
#import "RNITTextView.h"

using namespace facebook::react;

extern Class<RCTComponentViewProtocol> RNITTextInputCls(void);

@interface RCTViewComponentView (InputCommands)
- (void)setSelection:(NSInteger)start end:(NSInteger)end;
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
  _documentEvents = events;
  auto emitter = std::make_shared<RNITTextInputEventEmitter>();
  emitter->capture = [events](const std::string &payload) {
    NSString *json = [NSString stringWithUTF8String:payload.c_str()];
    [events addObject:RNITDecodeObject(json)];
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

@interface InlineTextTests : UIResponder <UIApplicationDelegate>
@property (nonatomic, strong) UIWindow *window;
@property (nonatomic, strong) RCTViewComponentView *component;
@end

@implementation InlineTextTests
- (RNITTextView *)mount:(NSDictionary *)content {
  [self.component removeFromSuperview];
  self.component = [[(Class)RNITTextInputCls() alloc] initWithFrame:CGRectMake(0, 50, 300, 160)];
  [self.window.rootViewController.view addSubview:self.component];
  auto props = std::make_shared<RNITTextInputProps>();
  props->initialContent = RNITEncodeObject(content).UTF8String;
  [self.component updateProps:props oldProps:nullptr];
  RNITTextView *input = (RNITTextView *)self.component.contentView;
  [input becomeFirstResponder];
  return input;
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
  [self testMarkedInsertion];
  return YES;
}
@end

int main(int argc, char **argv) {
  @autoreleasepool {
    return UIApplicationMain(argc, argv, nil, NSStringFromClass(InlineTextTests.class));
  }
}
