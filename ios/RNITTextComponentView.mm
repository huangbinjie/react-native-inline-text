#import <React/RCTViewComponentView.h>
#import <react/renderer/components/InlineTextSpec/ComponentDescriptors.h>
#import <react/renderer/components/InlineTextSpec/EventEmitters.h>
#import <react/renderer/components/InlineTextSpec/Props.h>

#import "RNITTextStorage.h"
#import "RNITTextView.h"

using namespace facebook::react;

@interface RNITTextComponentView : RCTViewComponentView
@end

@implementation RNITTextComponentView {
  RNITTextView *_textView;
}

- (NSObject *)accessibilityElement {
  return _textView;
}

- (BOOL)isAccessibilityElement {
  return NO;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider {
  return concreteComponentDescriptorProvider<RNITTextComponentDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame {
  if (self = [super initWithFrame:frame]) {
    static const auto defaultProps = std::make_shared<const RNITTextProps>();
    _props = defaultProps;
    _textView = [[RNITTextView alloc] initWithFrame:CGRectZero];
    _textView.editable = NO;
    _textView.selectable = NO;
    _textView.scrollEnabled = NO;
    self.contentView = _textView;

    __weak RNITTextComponentView *weakSelf = self;
    _textView.onLinkPress = ^(NSDictionary *link) {
      RNITTextComponentView *view = weakSelf;
      if (!view || !view->_eventEmitter) return;
      auto emitter = std::static_pointer_cast<const RNITTextEventEmitter>(view->_eventEmitter);
      emitter->onLinkPress({.payload = [RNITEncodeObject(link) UTF8String]});
    };
    _textView.onHeightChange = ^(CGFloat height) {
      RNITTextComponentView *view = weakSelf;
      if (!view || !view->_eventEmitter) return;
      auto emitter = std::static_pointer_cast<const RNITTextEventEmitter>(view->_eventEmitter);
      emitter->onContentHeight({.height = (float)height});
    };
  }
  return self;
}

- (void)updateProps:(Props::Shared const &)props oldProps:(Props::Shared const &)oldProps {
  const auto &previous = static_cast<const RNITTextProps &>(*_props);
  const auto &next = static_cast<const RNITTextProps &>(*props);
  if (!oldProps || previous.numberOfLines != next.numberOfLines) {
    NSUInteger lines = MAX(0, next.numberOfLines);
    _textView.textContainer.maximumNumberOfLines = lines;
    _textView.textContainer.lineBreakMode = lines ? NSLineBreakByTruncatingTail : NSLineBreakByWordWrapping;
    [_textView setNeedsLayout];
  }
  if (!oldProps || previous.content != next.content || previous.defaultTextStyle != next.defaultTextStyle) {
    NSString *json = [NSString stringWithUTF8String:next.defaultTextStyle.c_str()];
    NSDictionary *defaults = RNITDefaultStyle(RNITDecodeDefaultStyle(RNITDecodeObject(json)));
    _textView.preferredLineHeight = [defaults[@"lineHeight"] doubleValue];
    NSString *content = [NSString stringWithUTF8String:next.content.c_str()];
    NSDictionary *attributes = RNITAttributes(defaults, @{});
    _textView.font = attributes[NSFontAttributeName];
    _textView.attributedText = RNITDecodeText(content, defaults);
    _textView.typingAttributes = attributes;
    [_textView setNeedsLayout];
  }
  [super updateProps:props oldProps:oldProps];
}

- (void)updateLayoutMetrics:(LayoutMetrics const &)layoutMetrics
           oldLayoutMetrics:(LayoutMetrics const &)oldLayoutMetrics {
  _textView.verticalInsets = layoutMetrics.contentInsets.top + layoutMetrics.contentInsets.bottom;
  [super updateLayoutMetrics:layoutMetrics oldLayoutMetrics:oldLayoutMetrics];
}

- (void)prepareForRecycle {
  [super prepareForRecycle];
  _textView.attributedText = nil;
  [_textView resetMeasuredHeight];
}

@end

Class<RCTComponentViewProtocol> RNITTextCls(void) {
  return RNITTextComponentView.class;
}
