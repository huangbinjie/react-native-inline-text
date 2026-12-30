#import "RNITTextView.h"
#import "RNITTextStorage.h"
#import <CoreText/CoreText.h>

@interface RNITLayoutManager : NSLayoutManager <NSLayoutManagerDelegate>
@property (nonatomic, weak) RNITTextView *textView;
@end

@implementation RNITLayoutManager

- (BOOL)layoutManager:(NSLayoutManager *)layoutManager
    shouldSetLineFragmentRect:(inout CGRect *)lineFragmentRect
         lineFragmentUsedRect:(inout CGRect *)lineFragmentUsedRect
               baselineOffset:(inout CGFloat *)baselineOffset
              inTextContainer:(NSTextContainer *)textContainer
                forGlyphRange:(NSRange)glyphRange {
  if (!glyphRange.length) return NO;
  NSUInteger index = [self characterIndexForGlyphAtIndex:glyphRange.location];
  CGFloat target = [[self.textStorage attribute:RNITLineHeightAttribute atIndex:index effectiveRange:NULL] doubleValue];
  CGFloat extra = target - lineFragmentRect->size.height;
  if (extra <= 0) return NO;

  // Center the whole visual line so mixed fonts keep a shared baseline.
  lineFragmentRect->size.height += extra;
  lineFragmentUsedRect->size.height += extra;
  *baselineOffset += extra / 2;
  return YES;
}

- (void)setExtraLineFragmentRect:(CGRect)fragmentRect usedRect:(CGRect)usedRect textContainer:(NSTextContainer *)container {
  NSUInteger length = self.textStorage.length;
  CGFloat lineHeight = length
      ? [[self.textStorage attribute:RNITLineHeightAttribute atIndex:length - 1 effectiveRange:NULL] doubleValue]
      : self.textView.preferredLineHeight;
  CGFloat extra = lineHeight - fragmentRect.size.height;
  if (fragmentRect.size.height > 0 && extra > 0) {
    fragmentRect.size.height += extra;
    usedRect.size.height += extra;
  }
  [super setExtraLineFragmentRect:fragmentRect usedRect:usedRect textContainer:container];
}

- (void)drawUnderlineForGlyphRange:(NSRange)glyphs
                    underlineType:(NSUnderlineStyle)style
                   baselineOffset:(CGFloat)baseline
                 lineFragmentRect:(CGRect)lineRect
           lineFragmentGlyphRange:(NSRange)lineGlyphs
                  containerOrigin:(CGPoint)origin {
  __block BOOL hasShiftedBaseline = NO;
  if (style == NSUnderlineStyleSingle) {
    NSRange line = [self characterRangeForGlyphRange:lineGlyphs actualGlyphRange:NULL];
    [self.textStorage enumerateAttribute:NSBaselineOffsetAttributeName inRange:line options:0
                              usingBlock:^(NSNumber *offset, NSRange span, BOOL *stop) {
      if (offset.doubleValue == 0) return;
      hasShiftedBaseline = YES;
      *stop = YES;
    }];
  }
  if (!hasShiftedBaseline) {
    [super drawUnderlineForGlyphRange:glyphs underlineType:style baselineOffset:baseline
                     lineFragmentRect:lineRect lineFragmentGlyphRange:lineGlyphs containerOrigin:origin];
    return;
  }

  // TextKit can anchor a continuous underline to its first styled run.
  // Keep its glyph ranges and visual widths, but position the stroke from the glyph baseline.
  NSUInteger index = [self characterIndexForGlyphAtIndex:glyphs.location];
  NSDictionary *attributes = [self.textStorage attributesAtIndex:index effectiveRange:NULL];
  UIFont *font = attributes[NSFontAttributeName];
  CTFontRef metrics = (__bridge CTFontRef)font;
  CGFloat thickness = CTFontGetUnderlineThickness(metrics);
  CGFloat y = origin.y + CGRectGetMinY(lineRect) + [self locationForGlyphAtIndex:glyphs.location].y
      - CTFontGetUnderlinePosition(metrics) - thickness / 2;
  UIColor *color = attributes[NSUnderlineColorAttributeName] ?: attributes[NSForegroundColorAttributeName];
  NSTextContainer *container = [self textContainerForGlyphAtIndex:glyphs.location effectiveRange:NULL];
  CGContextRef context = UIGraphicsGetCurrentContext();
  CGContextSaveGState(context);
  [color setFill];
  [self enumerateEnclosingRectsForGlyphRange:glyphs
                     withinSelectedGlyphRange:NSMakeRange(NSNotFound, 0)
                              inTextContainer:container
                                   usingBlock:^(CGRect rect, BOOL *stop) {
    UIRectFill(CGRectMake(origin.x + CGRectGetMinX(rect), y, CGRectGetWidth(rect), thickness));
  }];
  CGContextRestoreGState(context);
}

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

@interface RNITTextView () <UIGestureRecognizerDelegate>
@end

@implementation RNITTextView {
  CGFloat _measuredHeight;
  UILabel *_placeholderLabel;
  UITapGestureRecognizer *_linkTap;
}

- (instancetype)initWithFrame:(CGRect)frame {
  NSTextContainer *container = [[NSTextContainer alloc] initWithSize:CGSizeZero];
  RNITLayoutManager *layout = RNITLayoutManager.new;
  layout.delegate = layout;
  [layout addTextContainer:container];
  NSTextStorage *storage __attribute__((objc_precise_lifetime)) = NSTextStorage.new;
  [storage addLayoutManager:layout];
  if (self = [super initWithFrame:frame textContainer:container]) {
    layout.textView = self;
    self.backgroundColor = UIColor.clearColor;
    self.textContainerInset = UIEdgeInsetsZero;
    self.textContainer.lineFragmentPadding = 0;
    self.keyboardDismissMode = UIScrollViewKeyboardDismissModeNone;
    _linkTap = [[UITapGestureRecognizer alloc] initWithTarget:self action:@selector(pressLink:)];
    _linkTap.cancelsTouchesInView = NO;
    _linkTap.delegate = self;
    [self addGestureRecognizer:_linkTap];
  }
  return self;
}

- (void)layoutSubviews {
  [super layoutSubviews];
  CGFloat width = self.bounds.size.width;
  if (width <= 0) return;
  _placeholderLabel.hidden = self.textStorage.length > 0;
  if (!_placeholderLabel.hidden) {
    _placeholderLabel.font = self.typingAttributes[NSFontAttributeName];
    _placeholderLabel.textAlignment = [self.typingAttributes[NSParagraphStyleAttributeName] alignment];
    _placeholderLabel.frame = CGRectMake(0, 0, width, [_placeholderLabel sizeThatFits:CGSizeMake(width, CGFLOAT_MAX)].height);
  }
  if (!self.editable && self.onLinkPress) [self refreshLinkAccessibilityActions];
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

- (CGRect)caretRectForPosition:(UITextPosition *)position {
  CGRect caret = [super caretRectForPosition:position];
  NSTextStorage *storage = self.textStorage;
  CGFloat inset = self.textContainerInset.top;
  if (!storage.length) {
    if (self.preferredLineHeight > 0) {
      UIFont *font = self.typingAttributes[NSFontAttributeName];
      caret.origin.y = inset;
      caret.size.height = MAX(ceil(font.lineHeight), self.preferredLineHeight);
    }
    return caret;
  }
  if (![storage attribute:RNITLineHeightAttribute atIndex:0 effectiveRange:NULL]) return caret;

  NSUInteger offset = [self offsetFromPosition:self.beginningOfDocument toPosition:position];
  NSLayoutManager *layout = self.layoutManager;
  [layout ensureLayoutForTextContainer:self.textContainer];
  CGRect line = layout.extraLineFragmentRect;
  if (offset < storage.length || CGRectIsEmpty(line)) {
    NSUInteger next = [layout glyphIndexForCharacterAtIndex:MIN(offset, storage.length - 1)];
    line = [layout lineFragmentRectForGlyphAtIndex:next effectiveRange:NULL];
    if (offset > 0 && offset < storage.length) {
      NSUInteger before = [layout glyphIndexForCharacterAtIndex:offset - 1];
      CGRect previous = [layout lineFragmentRectForGlyphAtIndex:before effectiveRange:NULL];
      CGFloat center = CGRectGetMidY(caret) - inset;
      if (fabs(center - CGRectGetMidY(previous)) < fabs(center - CGRectGetMidY(line))) line = previous;
    }
  }
  caret.origin.y = CGRectGetMinY(line) + inset;
  caret.size.height = CGRectGetHeight(line);
  return caret;
}

- (void)setPlaceholder:(NSString *)placeholder {
  _placeholder = [placeholder copy];
  if (!_placeholderLabel && placeholder.length) {
    _placeholderLabel = UILabel.new;
    _placeholderLabel.numberOfLines = 0;
    _placeholderLabel.isAccessibilityElement = NO;
    [self addSubview:_placeholderLabel];
  }
  _placeholderLabel.text = placeholder;
  _placeholderLabel.textColor = _placeholderTextColor ?: UIColor.placeholderTextColor;
  [self setNeedsLayout];
}

- (void)setPlaceholderTextColor:(UIColor *)color {
  _placeholderTextColor = color;
  _placeholderLabel.textColor = color ?: UIColor.placeholderTextColor;
}

- (void)setSingleLine:(BOOL)singleLine {
  if (_singleLine == singleLine) return;
  _singleLine = singleLine;
  self.textContainer.widthTracksTextView = !singleLine;
  self.textContainer.maximumNumberOfLines = singleLine ? 1 : 0;
  self.textContainer.size = CGSizeMake(singleLine ? CGFLOAT_MAX : self.bounds.size.width, CGFLOAT_MAX);
}

- (void)insertText:(NSString *)text {
  if (self.singleLine && [text isEqualToString:@"\n"] && self.markedTextRange) [self unmarkText];
  if (self.onStructuralKey && !self.markedTextRange) {
    if ([text isEqualToString:@"\n"]) {
      self.onStructuralKey(@"Enter", NO);
      return;
    }
    if ([text isEqualToString:@"\t"]) {
      self.onStructuralKey(@"Tab", NO);
      return;
    }
  }
  if (self.singleLine && [text rangeOfCharacterFromSet:NSCharacterSet.newlineCharacterSet].location != NSNotFound) {
    text = [text stringByReplacingOccurrencesOfString:@"\\s*[\\r\\n]+\\s*" withString:@" "
                                             options:NSRegularExpressionSearch range:NSMakeRange(0, text.length)];
    text = [text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    if (!text.length) return;
  }
  [super insertText:text];
}

- (void)deleteBackward {
  if (self.onStructuralKey && !self.markedTextRange && NSEqualRanges(self.selectedRange, NSMakeRange(0, 0))) {
    self.onStructuralKey(@"Backspace", NO);
    return;
  }
  if (!self.markedTextRange && !self.selectedRange.length && self.selectedRange.location > 0) {
    NSRange token;
    if ([self.textStorage attribute:RNITAtomicAttribute atIndex:self.selectedRange.location - 1
                longestEffectiveRange:&token inRange:NSMakeRange(0, self.textStorage.length)]) {
      self.selectedRange = token;
    }
  }
  [super deleteBackward];
}

- (void)setSelectedRange:(NSRange)selectedRange {
  [super setSelectedRange:RNITAtomicSelection(self.textStorage, selectedRange)];
}

- (NSDictionary *)linkAtPoint:(CGPoint)point {
  if (!self.textStorage.length) return nil;
  point.x -= self.textContainerInset.left;
  point.y -= self.textContainerInset.top;
  NSLayoutManager *layout = self.layoutManager;
  NSTextContainer *container = self.textContainer;
  NSUInteger glyph = [layout glyphIndexForPoint:point inTextContainer:container];
  if (glyph >= layout.numberOfGlyphs) return nil;

  CGRect rect = [layout boundingRectForGlyphRange:NSMakeRange(glyph, 1) inTextContainer:container];
  if (!CGRectContainsPoint(rect, point)) return nil;
  NSUInteger character = [layout characterIndexForGlyphAtIndex:glyph];
  NSRange range;
  NSString *identifier = [self.textStorage attribute:RNITLinkAttribute atIndex:character
                              longestEffectiveRange:&range inRange:NSMakeRange(0, self.textStorage.length)];
  return identifier ? @{@"id": identifier, @"range": RNITEncodeRange(range)} : nil;
}

- (BOOL)gestureRecognizer:(UIGestureRecognizer *)recognizer shouldReceiveTouch:(UITouch *)touch {
  return recognizer != _linkTap || (self.onLinkPress && [self linkAtPoint:[touch locationInView:self]] != nil);
}

- (BOOL)gestureRecognizer:(UIGestureRecognizer *)recognizer
    shouldRecognizeSimultaneouslyWithGestureRecognizer:(UIGestureRecognizer *)other {
  return recognizer == _linkTap;
}

- (void)pressLink:(UITapGestureRecognizer *)recognizer {
  NSDictionary *link = [self linkAtPoint:[recognizer locationInView:self]];
  if (link && self.onLinkPress) self.onLinkPress(link);
}

- (void)refreshLinkAccessibilityActions {
  NSMutableArray<UIAccessibilityCustomAction *> *actions = NSMutableArray.array;
  NSTextStorage *storage = self.textStorage;
  NSLayoutManager *layout = self.layoutManager;
  NSRange visible = [layout characterRangeForGlyphRange:[layout glyphRangeForTextContainer:self.textContainer]
                                       actualGlyphRange:NULL];
  __weak RNITTextView *weakSelf = self;
  [storage enumerateAttribute:RNITLinkAttribute inRange:NSMakeRange(0, storage.length) options:0
                   usingBlock:^(NSString *identifier, NSRange range, BOOL *stop) {
    if (!identifier || !NSLocationInRange(range.location, visible)) return;
    NSDictionary *link = @{@"id": identifier, @"range": RNITEncodeRange(range)};
    NSString *name = [storage.string substringWithRange:range];
    UIAccessibilityCustomAction *action = [[UIAccessibilityCustomAction alloc] initWithName:name
        actionHandler:^BOOL(UIAccessibilityCustomAction *activated) {
      if (!weakSelf.onLinkPress) return NO;
      weakSelf.onLinkPress(link);
      return YES;
    }];
    [actions addObject:action];
  }];
  self.accessibilityCustomActions = actions;
}

- (NSArray<UIKeyCommand *> *)keyCommands {
  NSArray *commands = super.keyCommands;
  if (!self.onStructuralKey) return commands;
  UIKeyCommand *tab = [UIKeyCommand keyCommandWithInput:@"\t" modifierFlags:0 action:@selector(handleTab:)];
  UIKeyCommand *backTab = [UIKeyCommand keyCommandWithInput:@"\t" modifierFlags:UIKeyModifierShift
                                                    action:@selector(handleTab:)];
  tab.wantsPriorityOverSystemBehavior = YES;
  backTab.wantsPriorityOverSystemBehavior = YES;
  return [(commands ?: @[]) arrayByAddingObjectsFromArray:@[tab, backTab]];
}

- (void)handleTab:(UIKeyCommand *)command {
  if (self.markedTextRange) [self unmarkText];
  if (self.onStructuralKey) self.onStructuralKey(@"Tab", (command.modifierFlags & UIKeyModifierShift) != 0);
}

- (void)paste:(id)sender {
  [self pasteFromPasteboard:UIPasteboard.generalPasteboard];
}

- (void)pasteFromPasteboard:(UIPasteboard *)pasteboard {
  if (self.singleLine) {
    NSString *plain = [pasteboard.string stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    if (plain.length) [self insertText:plain];
    return;
  }
  if (self.onHtmlPaste) {
    NSData *data = [pasteboard dataForPasteboardType:@"public.html"];
    NSString *html = data ? [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] : nil;
    if (html.length) {
      self.onHtmlPaste(html);
      return;
    }
  }
  NSString *text = pasteboard.string;
  if (text.length) [super insertText:text];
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
