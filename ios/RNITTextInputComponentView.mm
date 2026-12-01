#import <React/RCTViewComponentView.h>
#import <react/renderer/components/InlineTextSpec/ComponentDescriptors.h>
#import <react/renderer/components/InlineTextSpec/EventEmitters.h>
#import <react/renderer/components/InlineTextSpec/Props.h>
#import <react/renderer/components/InlineTextSpec/RCTComponentViewHelpers.h>

#import "RNITTextStorage.h"
#import "RNITTextView.h"

using namespace facebook::react;

// UIKit can commit several composing edits as one change. Find its net
// replacement in UTF-16, keeping surrogate pairs intact.
static NSRange RNITFindReplacement(NSString *before, NSString *after, NSRange hint, NSUInteger *insertedLength) {
  NSUInteger shared = MIN(before.length, after.length);
  NSUInteger prefixLimit = hint.location == NSNotFound ? shared : MIN(shared, hint.location);
  NSUInteger start = 0;
  while (start < prefixLimit && [before characterAtIndex:start] == [after characterAtIndex:start]) ++start;
  if (start && ((start < before.length && CFStringIsSurrogateLowCharacter([before characterAtIndex:start])) ||
                (start < after.length && CFStringIsSurrogateLowCharacter([after characterAtIndex:start])))) {
    --start;
  }

  NSUInteger suffixLimit = shared - start;
  if (hint.location != NSNotFound) suffixLimit = MIN(suffixLimit, before.length - NSMaxRange(hint));
  NSUInteger suffix = 0;
  while (suffix < suffixLimit &&
         [before characterAtIndex:before.length - suffix - 1] == [after characterAtIndex:after.length - suffix - 1]) {
    ++suffix;
  }
  if (suffix && CFStringIsSurrogateLowCharacter([before characterAtIndex:before.length - suffix])) --suffix;
  *insertedLength = after.length - start - suffix;
  return NSMakeRange(start, before.length - start - suffix);
}

@interface RNITTextInputComponentView : RCTViewComponentView <RCTRNITTextInputViewProtocol, UITextViewDelegate>
@end

@implementation RNITTextInputComponentView {
  RNITTextView *_textView;
  NSDictionary *_defaults;
  NSDictionary *_typingStyle;
  NSDictionary *_lastSelectionState;
  NSString *_committedText;
  NSString *_proposedText;
  NSRange _proposedRange;
  NSUInteger _proposedInsertedLength;
  NSRange _selection;
  BOOL _initialized;
  BOOL _updating;
  BOOL _syncScheduled;
  BOOL _defaultStyleNeedsRefresh;
}

- (NSObject *)accessibilityElement {
  return _textView;
}

- (BOOL)isAccessibilityElement {
  return NO;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider {
  return concreteComponentDescriptorProvider<RNITTextInputComponentDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame {
  if (self = [super initWithFrame:frame]) {
    static const auto defaultProps = std::make_shared<const RNITTextInputProps>();
    _props = defaultProps;
    _defaults = RNITDefaultStyle(nil);
    _typingStyle = @{};
    _committedText = @"";
    _textView = [[RNITTextView alloc] initWithFrame:CGRectZero];
    _textView.delegate = self;
    self.contentView = _textView;

    __weak RNITTextInputComponentView *weakSelf = self;
    _textView.onCompositionEnd = ^{
      [weakSelf scheduleSync];
    };
    _textView.onHeightChange = ^(CGFloat height) {
      RNITTextInputComponentView *view = weakSelf;
      if (!view || !view->_eventEmitter) return;
      auto emitter = std::static_pointer_cast<const RNITTextInputEventEmitter>(view->_eventEmitter);
      emitter->onContentHeight({.height = (float)height});
    };
  }
  return self;
}

- (void)updateProps:(Props::Shared const &)props oldProps:(Props::Shared const &)oldProps {
  const auto &previous = static_cast<const RNITTextInputProps &>(*_props);
  const auto &next = static_cast<const RNITTextInputProps &>(*props);
  BOOL defaultsChanged = !_initialized || previous.defaultTextStyle != next.defaultTextStyle;
  if (defaultsChanged) {
    NSString *json = [NSString stringWithUTF8String:next.defaultTextStyle.c_str()];
    _defaults = RNITDefaultStyle(RNITDecodeStyle(RNITDecodeObject(json), NO));
  }

  if (!_initialized) {
    _initialized = YES;
    NSString *json = [NSString stringWithUTF8String:next.initialContent.c_str()];
    NSAttributedString *initial = RNITDecodeText(json, _defaults) ?: [[NSAttributedString alloc] initWithString:@""];
    [self installText:initial selection:NSMakeRange(0, 0)];
  } else if (defaultsChanged) {
    _defaultStyleNeedsRefresh = YES;
    [self refreshDefaultStyle];
  }
  [super updateProps:props oldProps:oldProps];
}

- (void)refreshDefaultStyle {
  // Removing marked attributes in the middle of composition interrupts the IME.
  if (_textView.markedTextRange) return;
  _defaultStyleNeedsRefresh = NO;
  _updating = YES;
  NSTextStorage *storage = _textView.textStorage;
  [storage beginEditing];
  [storage enumerateAttribute:RNITStyleAttribute inRange:NSMakeRange(0, storage.length) options:0
                   usingBlock:^(NSDictionary *style, NSRange range, BOOL *stop) {
    RNITSetStyle(storage, range, self->_defaults, style ?: @{});
  }];
  [storage endEditing];
  [self updateTypingAttributes];
  [_textView setNeedsLayout];
  _updating = NO;
  [self publishSelection];
}

- (void)installText:(NSAttributedString *)text selection:(NSRange)selection {
  _updating = YES;
  if (_textView.markedTextRange) [_textView unmarkText];
  _proposedText = nil;
  _defaultStyleNeedsRefresh = NO;
  _committedText = text.string;
  _textView.attributedText = text;
  _textView.selectedRange = selection;
  _selection = selection;
  _typingStyle = [self styleForSelection:selection];
  [self updateTypingAttributes];
  [_textView setNeedsLayout];
  _updating = NO;
  [self scheduleSync];
}

- (NSDictionary *)styleForSelection:(NSRange)selection {
  NSUInteger index = selection.location;
  if (!selection.length && index) --index;
  return RNITStyleAtIndex(_textView.textStorage, index);
}

- (void)updateTypingAttributes {
  _textView.typingAttributes = RNITAttributes(_defaults, _typingStyle);
}

- (void)publishEdit:(NSDictionary *)edit {
  if (!_eventEmitter) return;
  NSString *json = RNITEncodeObject(@{@"edit": edit, @"selection": RNITEncodeRange(_selection)});
  auto emitter = std::static_pointer_cast<const RNITTextInputEventEmitter>(_eventEmitter);
  emitter->onTextEdit({.payload = json.UTF8String});
}

- (void)publishSelection {
  if (!_eventEmitter || _textView.markedTextRange) return;
  NSDictionary *state = RNITSelectionState(_textView.textStorage, _selection, _defaults, _typingStyle);
  if ([_lastSelectionState isEqual:state]) return;
  _lastSelectionState = state;
  NSString *json = RNITEncodeObject(state);
  auto emitter = std::static_pointer_cast<const RNITTextInputEventEmitter>(_eventEmitter);
  emitter->onSelectionState({.payload = json.UTF8String});
}

- (void)scheduleSync {
  if (_updating || _syncScheduled) return;
  _syncScheduled = YES;
  __weak RNITTextInputComponentView *weakSelf = self;
  dispatch_async(dispatch_get_main_queue(), ^{
    RNITTextInputComponentView *view = weakSelf;
    if (!view) return;
    view->_syncScheduled = NO;
    if (view->_initialized) [view synchronizeInput];
  });
}

- (void)synchronizeInput {
  if (_updating || _textView.markedTextRange) return;

  NSTextStorage *storage = _textView.textStorage;
  NSString *current = [storage.string copy];
  NSRange selection = _textView.selectedRange;
  NSRange previousSelection = _selection;
  _selection = selection;

  BOOL matchesProposal = [_proposedText isEqualToString:current];
  if (![_committedText isEqualToString:current] || (matchesProposal && _proposedRange.length)) {
    // Prefer the original UIKit range. A diff alone cannot distinguish deleting
    // the first of two equal characters from deleting the second.
    NSUInteger insertedLength = _proposedInsertedLength;
    NSRange hint = _proposedText ? _proposedRange : NSMakeRange(NSNotFound, 0);
    NSRange replaced = matchesProposal ? hint : RNITFindReplacement(_committedText, current, hint, &insertedLength);
    NSRange insertion = NSMakeRange(replaced.location, insertedLength);
    _updating = YES;
    if (insertedLength) {
      RNITSetStyle(storage, insertion, _defaults, _typingStyle);
    }
    _committedText = current;
    [self updateTypingAttributes];
    [_textView setNeedsLayout];
    _updating = NO;
    [self publishEdit:@{@"kind": @"replace", @"range": RNITEncodeRange(replaced),
                        @"inserted": RNITEncodeText(storage, insertion)}];
  } else if (!NSEqualRanges(previousSelection, selection)) {
    _typingStyle = [self styleForSelection:selection];
    [self updateTypingAttributes];
  }
  _proposedText = nil;
  [_textView invalidateSelectionFrom:previousSelection];
  if (_defaultStyleNeedsRefresh) [self refreshDefaultStyle];
  [self publishSelection];
}

- (BOOL)textView:(UITextView *)textView shouldChangeTextInRange:(NSRange)range replacementText:(NSString *)text {
  if (!_updating && [textView.text isEqualToString:_committedText]) {
    _proposedText = [_committedText stringByReplacingCharactersInRange:range withString:text];
    _proposedRange = range;
    _proposedInsertedLength = text.length;
  }
  return YES;
}

- (void)textViewDidChange:(UITextView *)textView {
  [self scheduleSync];
}

- (void)textViewDidChangeSelection:(UITextView *)textView {
  [self scheduleSync];
}

- (void)focus {
  [_textView becomeFirstResponder];
}

- (void)blur {
  [_textView resignFirstResponder];
}

- (void)finishComposition {
  if (_textView.markedTextRange) [_textView unmarkText];
  [self synchronizeInput];
}

- (void)setSelection:(NSInteger)start end:(NSInteger)end {
  [self finishComposition];
  NSRange target = RNITDecodeRange(@{@"start": @(start), @"end": @(end)}, _committedText);
  if (target.location == NSNotFound) return;
  _textView.selectedRange = target;
  [self synchronizeInput];
}

- (void)applyStyle:(NSString *)payload {
  NSDictionary *request = RNITDecodeObject(payload);
  NSDictionary *patch = RNITDecodeStyle(request[@"patch"], YES);
  if (!patch) return;

  [self finishComposition];
  NSRange previous = _selection;
  NSRange target = request[@"selection"] ? RNITDecodeRange(request[@"selection"], _committedText) : previous;
  if (target.location == NSNotFound) return;

  _updating = YES;
  _selection = target;
  if (!NSEqualRanges(previous, target)) {
    _textView.selectedRange = target;
    _typingStyle = [self styleForSelection:target];
  }

  __block BOOL changed = NO;
  if (target.length == 0) {
    _typingStyle = RNITStyleByApplyingPatch(_typingStyle, patch);
  } else {
    NSTextStorage *storage = _textView.textStorage;
    [storage beginEditing];
    [storage enumerateAttribute:RNITStyleAttribute inRange:target options:0
                     usingBlock:^(NSDictionary *style, NSRange span, BOOL *stop) {
      NSDictionary *updated = RNITStyleByApplyingPatch(style ?: @{}, patch);
      if ([updated isEqual:style]) return;
      changed = YES;
      RNITSetStyle(storage, span, self->_defaults, updated);
    }];
    [storage endEditing];
    _typingStyle = [self styleForSelection:target];
    [_textView setNeedsLayout];
  }
  [self updateTypingAttributes];
  _updating = NO;
  [_textView invalidateSelectionFrom:previous];
  if (changed) [self publishEdit:@{@"kind": @"style", @"range": RNITEncodeRange(target), @"patch": patch}];
  [self publishSelection];
}

- (void)replaceContent:(NSString *)payload start:(NSInteger)start end:(NSInteger)end {
  NSAttributedString *text = RNITDecodeText(payload, _defaults);
  if (!text) return;
  NSRange range = RNITDecodeRange(@{@"start": @(start), @"end": @(end)}, text.string);
  if (range.location != NSNotFound) [self installText:text selection:range];
}

- (void)handleCommand:(NSString const *)commandName args:(NSArray const *)args {
  RCTRNITTextInputHandleCommand(self, commandName, args);
}

- (void)updateLayoutMetrics:(LayoutMetrics const &)layoutMetrics
           oldLayoutMetrics:(LayoutMetrics const &)oldLayoutMetrics {
  _textView.verticalInsets = layoutMetrics.contentInsets.top + layoutMetrics.contentInsets.bottom;
  [super updateLayoutMetrics:layoutMetrics oldLayoutMetrics:oldLayoutMetrics];
}

- (void)prepareForRecycle {
  [super prepareForRecycle];
  _initialized = NO;
  _lastSelectionState = nil;
  _updating = YES;
  [_textView resignFirstResponder];
  _textView.attributedText = nil;
  [_textView resetMeasuredHeight];
  _updating = NO;
}

@end

Class<RCTComponentViewProtocol> RNITTextInputCls(void) {
  return RNITTextInputComponentView.class;
}
