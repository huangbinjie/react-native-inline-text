#import <React/RCTConversions.h>
#import <React/RCTViewComponentView.h>
#import <react/renderer/components/InlineTextSpec/ComponentDescriptors.h>
#import <react/renderer/components/InlineTextSpec/EventEmitters.h>
#import <react/renderer/components/InlineTextSpec/Props.h>
#import <react/renderer/components/InlineTextSpec/RCTComponentViewHelpers.h>

#import "RNITTextStorage.h"
#import "RNITTextView.h"

using namespace facebook::react;

@interface RNITTextInputComponentView : RCTViewComponentView <RCTRNITTextInputViewProtocol, UITextViewDelegate>
@end

@implementation RNITTextInputComponentView {
  RNITTextView *_textView;
  NSDictionary *_defaults;
  NSDictionary *_typingStyle;
  NSDictionary *_lastSelectionState;
  NSRange _replacedRange;
  NSUInteger _insertedLength;
  NSRange _selection;
  BOOL _initialized;
  BOOL _updating;
  BOOL _syncScheduled;
  BOOL _hasMultipleEdits;
  BOOL _restoringUndo;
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
    _replacedRange = NSMakeRange(NSNotFound, 0);
    _textView = [[RNITTextView alloc] initWithFrame:CGRectZero];
    _textView.delegate = self;
    self.contentView = _textView;
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(recordTextStorageEdit:)
                                                name:NSTextStorageWillProcessEditingNotification object:_textView.textStorage];

    __weak RNITTextInputComponentView *weakSelf = self;
    _textView.onCompositionEnd = ^{
      [weakSelf scheduleSync];
    };
    _textView.onLinkPress = ^(NSDictionary *link) {
      [weakSelf synchronizeInput];
      [weakSelf publishDocumentChange:@{@"link": link}];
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
  _textView.editable = next.editable;
  _textView.singleLine = next.singleLine;
  _textView.scrollEnabled = next.scrollEnabled;
  _textView.spellCheckingType = next.spellCheck ? UITextSpellCheckingTypeDefault : UITextSpellCheckingTypeNo;
  _textView.autocorrectionType = next.spellCheck ? UITextAutocorrectionTypeDefault : UITextAutocorrectionTypeNo;
  if (!_initialized || previous.placeholder != next.placeholder) {
    _textView.placeholder = RCTNSStringFromString(next.placeholder);
  }
  if (!_initialized || previous.placeholderTextColor != next.placeholderTextColor) {
    _textView.placeholderTextColor = RCTUIColorFromSharedColor(next.placeholderTextColor);
  }
  __weak RNITTextInputComponentView *weakSelf = self;
  if (next.interceptStructuralKeys) {
    _textView.onStructuralKey = ^(NSString *key, BOOL shifted) {
      [weakSelf synchronizeInput];
      [weakSelf publishDocumentChange:@{@"key": key, @"shiftKey": @(shifted)}];
    };
  } else {
    _textView.onStructuralKey = nil;
  }
  if (next.interceptHtmlPaste) {
    _textView.onHtmlPaste = ^(NSString *html) {
      [weakSelf finishComposition];
      [weakSelf publishDocumentChange:@{@"html": html}];
    };
  } else {
    _textView.onHtmlPaste = nil;
  }
  if (!_initialized || previous.selectionColor != next.selectionColor) {
    _textView.tintColor = RCTUIColorFromSharedColor(next.selectionColor);
    [_textView invalidateSelectionFrom:NSMakeRange(0, 0)];
  }
  BOOL defaultsChanged = !_initialized || previous.defaultTextStyle != next.defaultTextStyle;
  if (defaultsChanged) {
    NSString *json = [NSString stringWithUTF8String:next.defaultTextStyle.c_str()];
    _defaults = RNITDefaultStyle(RNITDecodeDefaultStyle(RNITDecodeObject(json)));
    _textView.preferredLineHeight = [_defaults[@"lineHeight"] doubleValue];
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

- (void)didMoveToWindow {
  [super didMoveToWindow];
  if (self.window && static_cast<const RNITTextInputProps &>(*_props).autoFocus) [self focus];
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
  _replacedRange = NSMakeRange(NSNotFound, 0);
  _defaultStyleNeedsRefresh = NO;
  _textView.attributedText = text;
  [_textView.undoManager removeAllActions];
  _textView.selectedRange = selection;
  _selection = _textView.selectedRange;
  _typingStyle = [self styleForSelection:_selection];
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
  NSMutableDictionary *attributes = [RNITAttributes(_defaults, _typingStyle) mutableCopy];
  NSTextStorage *storage = _textView.textStorage;
  NSUInteger end = NSMaxRange(_selection);
  if (_selection.location > 0 && end < storage.length) {
    for (NSString *attribute in @[RNITLinkAttribute, RNITIdentityAttribute]) {
      NSString *left = [storage attribute:attribute atIndex:_selection.location - 1 effectiveRange:NULL];
      NSString *right = [storage attribute:attribute atIndex:end effectiveRange:NULL];
      if ([left isEqual:right]) attributes[attribute] = left;
    }
  }
  _textView.typingAttributes = attributes;
}

- (void)publishDocumentChange:(NSDictionary *)change {
  if (!_eventEmitter) return;
  NSMutableDictionary *event = [change mutableCopy];
  event[@"selection"] = RNITEncodeRange(_selection);
  NSString *json = RNITEncodeObject(event);
  auto emitter = std::static_pointer_cast<const RNITTextInputEventEmitter>(_eventEmitter);
  emitter->onDocumentChange({.payload = json.UTF8String});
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
  NSRange selection = _textView.selectedRange;
  NSRange previousSelection = _selection;
  _selection = selection;

  if (_replacedRange.location != NSNotFound) {
    NSRange insertion = NSMakeRange(_replacedRange.location, _insertedLength);
    _updating = YES;
    if (_restoringUndo) {
      _typingStyle = [self styleForSelection:selection];
    } else if (!_hasMultipleEdits && insertion.length) {
      RNITSetStyle(storage, insertion, _defaults, _typingStyle);
    }
    [self updateTypingAttributes];
    [_textView setNeedsLayout];
    _updating = NO;
    [self publishDocumentChange:@{@"edit": @{@"kind": @"replace", @"range": RNITEncodeRange(_replacedRange),
                                             @"inserted": RNITEncodeText(storage, insertion)}}];
  } else if (!NSEqualRanges(previousSelection, selection)) {
    _typingStyle = [self styleForSelection:selection];
    [self updateTypingAttributes];
  }
  _replacedRange = NSMakeRange(NSNotFound, 0);
  [_textView invalidateSelectionFrom:previousSelection];
  if (_defaultStyleNeedsRefresh) [self refreshDefaultStyle];
  [self publishSelection];
}

- (void)recordTextStorageEdit:(NSNotification *)notification {
  NSTextStorage *storage = notification.object;
  if (_updating || !(storage.editedMask & NSTextStorageEditedCharacters)) return;

  NSRange inserted = storage.editedRange;
  NSInteger delta = storage.changeInLength;
  NSUInteger removedLength = (NSInteger)inserted.length - delta;
  _hasMultipleEdits = _replacedRange.location != NSNotFound;
  if (!_hasMultipleEdits) {
    _replacedRange = NSMakeRange(inserted.location, removedLength);
    _insertedLength = inserted.length;
  } else {
    // Keep the pending span in both the original and current text. The new
    // edit can extend it on either side, including during IME composition.
    NSUInteger start = MIN(_replacedRange.location, inserted.location);
    NSUInteger pendingEnd = _replacedRange.location + _insertedLength;
    NSUInteger currentEnd = MAX(pendingEnd, inserted.location + removedLength);
    NSUInteger originalEnd = NSMaxRange(_replacedRange) + (currentEnd - pendingEnd);
    _replacedRange = NSMakeRange(start, originalEnd - start);
    _insertedLength = (NSInteger)(currentEnd - start) + delta;
  }
  if (!_replacedRange.length && !_insertedLength) _replacedRange = NSMakeRange(NSNotFound, 0);
  NSUndoManager *undoManager = _textView.undoManager;
  _restoringUndo = undoManager.isUndoing || undoManager.isRedoing;
  [self scheduleSync];
}

- (void)textViewDidChangeSelection:(UITextView *)textView {
  if (!_updating && !textView.markedTextRange) {
    NSRange selection = textView.selectedRange;
    NSRange adjusted = RNITAtomicSelection(textView.textStorage, selection);
    if (!NSEqualRanges(selection, adjusted)) textView.selectedRange = adjusted;
  }
  [self scheduleSync];
}

- (void)textViewDidBeginEditing:(UITextView *)textView {
  if (_updating) return;
  [self synchronizeInput];
  [self publishDocumentChange:@{@"focus": @YES}];
  _lastSelectionState = nil;
  [self publishSelection];
}

- (void)textViewDidEndEditing:(UITextView *)textView {
  if (_updating) return;
  [self finishComposition];
  [self publishDocumentChange:@{@"focus": @NO}];
  _lastSelectionState = nil;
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

- (void)flushEdits:(NSInteger)requestId {
  [self finishComposition];
  [self publishDocumentChange:@{@"flushId": @(requestId)}];
}

- (void)setCaretFromPoint:(float)x y:(float)y {
  [self finishComposition];
  CGPoint point = [self convertPoint:CGPointMake(x, y) toView:_textView];
  UITextPosition *position = [_textView closestPositionToPoint:point];
  if (position) {
    _textView.selectedTextRange = [_textView textRangeFromPosition:position toPosition:position];
    [self synchronizeInput];
  }
  [self focus];
}

- (void)setSelection:(NSInteger)start end:(NSInteger)end {
  [self finishComposition];
  NSRange target = RNITDecodeRange(@{@"start": @(start), @"end": @(end)}, _textView.textStorage.string);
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
  NSRange target = request[@"selection"] ? RNITDecodeRange(request[@"selection"], _textView.textStorage.string) : previous;
  if (target.location == NSNotFound) return;
  target = RNITAtomicSelection(_textView.textStorage, target);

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
  if (changed) {
    [self publishDocumentChange:@{@"edit": @{@"kind": @"style", @"range": RNITEncodeRange(target), @"patch": patch}}];
  }
  [self publishSelection];
}

- (void)replaceContent:(NSString *)payload start:(NSInteger)start end:(NSInteger)end {
  NSAttributedString *text = RNITDecodeText(payload, _defaults);
  if (!text) return;
  NSRange range = RNITDecodeRange(@{@"start": @(start), @"end": @(end)}, text.string);
  if (range.location == NSNotFound) return;
  [self synchronizeInput];
  [self installText:text selection:range];
  [self publishDocumentChange:@{@"content": RNITEncodeText(text, NSMakeRange(0, text.length))}];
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
