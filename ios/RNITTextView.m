#import "RNITTextView.h"

@interface RNITLayoutManager : NSLayoutManager
@property (nonatomic, weak) UITextView *textView;
@end

@implementation RNITLayoutManager

- (void)drawBackgroundForGlyphRange:(NSRange)glyphs atPoint:(CGPoint)origin {
  [super drawBackgroundForGlyphRange:glyphs atPoint:origin];
  UITextView *view = self.textView;
  if (!view.isFirstResponder || view.selectedRange.length == 0) return;

  NSRange visible = [self characterRangeForGlyphRange:glyphs actualGlyphRange:NULL];
  NSRange selection = NSIntersectionRange(visible, view.selectedRange);
  UIColor *overlay = [view.tintColor colorWithAlphaComponent:0.32];
  [overlay setFill];
  [self.textStorage enumerateAttribute:NSBackgroundColorAttributeName inRange:selection options:0
                            usingBlock:^(UIColor *background, NSRange span, BOOL *stop) {
    if (!background) return;
    NSRange selectedGlyphs = [self glyphRangeForCharacterRange:span actualCharacterRange:NULL];
    [self enumerateEnclosingRectsForGlyphRange:selectedGlyphs
                       withinSelectedGlyphRange:NSMakeRange(NSNotFound, 0)
                                inTextContainer:view.textContainer
                                     usingBlock:^(CGRect rect, BOOL *stopDrawing) {
      UIRectFillUsingBlendMode(CGRectOffset(rect, origin.x, origin.y), kCGBlendModeNormal);
    }];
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
