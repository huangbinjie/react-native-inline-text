#import "RNITTextView.h"
#import "RNITTextStorage.h"

@interface RNITLayoutManager : NSLayoutManager
@property (nonatomic, weak) UITextView *textView;
@end

@implementation RNITLayoutManager

- (void)drawBackgroundForGlyphRange:(NSRange)glyphs atPoint:(CGPoint)origin {
  [super drawBackgroundForGlyphRange:glyphs atPoint:origin];
  UITextView *view = self.textView;
  NSRange visible = [self characterRangeForGlyphRange:glyphs actualGlyphRange:NULL];
  NSRange selection = view.isFirstResponder ? view.selectedRange : NSMakeRange(0, 0);
  NSString *text = self.textStorage.string;
  NSCharacterSet *newlines = NSCharacterSet.newlineCharacterSet;
  // TextKit's built-in multiline background can extend to the container edge.
  [self.textStorage enumerateAttribute:RNITBackgroundAttribute inRange:visible options:0
                            usingBlock:^(UIColor *color, NSRange span, BOOL *stop) {
    if (!color) return;
    NSRange spanGlyphs = [self glyphRangeForCharacterRange:span actualCharacterRange:NULL];
    [self enumerateLineFragmentsForGlyphRange:spanGlyphs
                                   usingBlock:^(CGRect rect, CGRect usedRect, NSTextContainer *container,
                                                NSRange lineGlyphs, BOOL *stopLine) {
      NSRange line = [self characterRangeForGlyphRange:lineGlyphs actualGlyphRange:NULL];
      NSRange covered = NSIntersectionRange(span, line);
      while (covered.length && [newlines characterIsMember:[text characterAtIndex:NSMaxRange(covered) - 1]]) {
        covered.length--;
      }
      if (!covered.length) return;
      [self fillHighlight:covered color:color inContainer:container origin:origin];

      NSRange selected = NSIntersectionRange(covered, selection);
      if (selected.length) {
        [self fillHighlight:selected color:[view.tintColor colorWithAlphaComponent:0.32]
                inContainer:container origin:origin];
      }
    }];
  }];
}

- (void)fillHighlight:(NSRange)range color:(UIColor *)color
          inContainer:(NSTextContainer *)container origin:(CGPoint)origin {
  [color setFill];
  NSRange glyphs = [self glyphRangeForCharacterRange:range actualCharacterRange:NULL];
  [self enumerateEnclosingRectsForGlyphRange:glyphs
                     withinSelectedGlyphRange:NSMakeRange(NSNotFound, 0)
                              inTextContainer:container
                                   usingBlock:^(CGRect rect, BOOL *stop) {
    UIRectFillUsingBlendMode(CGRectOffset(rect, origin.x, origin.y), kCGBlendModeNormal);
  }];
}

@end

@implementation RNITTextView {
  CGFloat _measuredHeight;
}

- (instancetype)initWithFrame:(CGRect)frame {
  NSTextContainer *container = [[NSTextContainer alloc] initWithSize:CGSizeZero];
  RNITLayoutManager *layout = RNITLayoutManager.new;
  [layout addTextContainer:container];
  NSTextStorage *storage __attribute__((objc_precise_lifetime)) = NSTextStorage.new;
  [storage addLayoutManager:layout];
  if (self = [super initWithFrame:frame textContainer:container]) {
    layout.textView = self;
    self.backgroundColor = UIColor.clearColor;
    self.textContainerInset = UIEdgeInsetsZero;
    self.textContainer.lineFragmentPadding = 0;
    self.keyboardDismissMode = UIScrollViewKeyboardDismissModeNone;
  }
  return self;
}

- (void)layoutSubviews {
  [super layoutSubviews];
  CGFloat width = self.bounds.size.width;
  if (width <= 0) return;
  CGFloat height = ceil([self sizeThatFits:CGSizeMake(width, CGFLOAT_MAX)].height + self.verticalInsets);
  if (height == _measuredHeight) return;
  _measuredHeight = height;
  if (self.onHeightChange) self.onHeightChange(height);
}

- (void)setVerticalInsets:(CGFloat)verticalInsets {
  if (_verticalInsets == verticalInsets) return;
  _verticalInsets = verticalInsets;
  [self setNeedsLayout];
}

- (void)resetMeasuredHeight {
  _measuredHeight = 0;
  [self setNeedsLayout];
}

- (void)unmarkText {
  [super unmarkText];
  if (self.onCompositionEnd) self.onCompositionEnd();
}

- (void)paste:(id)sender {
  NSString *text = UIPasteboard.generalPasteboard.string;
  if (text.length) [self insertText:text];
}

- (void)invalidateSelectionFrom:(NSRange)previous {
  for (NSValue *range in @[[NSValue valueWithRange:previous], [NSValue valueWithRange:self.selectedRange]]) {
    NSRange span = range.rangeValue;
    if (span.length && NSMaxRange(span) <= self.textStorage.length) {
      [self.layoutManager invalidateDisplayForCharacterRange:span];
    }
  }
}

@end
