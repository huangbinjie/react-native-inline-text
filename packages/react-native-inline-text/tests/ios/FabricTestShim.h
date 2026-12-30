#pragma once

#import <UIKit/UIKit.h>
#include <functional>
#include <memory>
#include <string>

// Only the Fabric surface touched by RNITTextInputComponentView.
namespace facebook {
namespace react {
using ComponentDescriptorProvider = int;
template <typename T> int concreteComponentDescriptorProvider() { return 0; }
struct RNITTextInputComponentDescriptor {};
struct RNITTextComponentDescriptor {};
struct Props { using Shared = std::shared_ptr<const Props>; };
struct RNITTextInputProps : Props {
  std::string defaultTextStyle, initialContent, placeholder;
  UIColor *selectionColor = nil, *placeholderTextColor = nil;
  bool autoFocus = false, editable = true, scrollEnabled = true, spellCheck = true;
  bool singleLine = false, interceptStructuralKeys = false, interceptHtmlPaste = false;
};
struct RNITTextProps : Props {
  std::string defaultTextStyle, content;
  int numberOfLines = 0;
};
struct LayoutMetrics { struct { float top, bottom; } contentInsets; };
struct EventEmitter {
  struct Payload { std::string payload; };
  struct Height { float height; };
  std::function<void(const std::string &)> captureDocument;
  std::function<void(const std::string &)> captureSelection;
  void onContentHeight(Height) const {}
};
struct RNITTextInputEventEmitter : EventEmitter {
  void onDocumentChange(Payload event) const { captureDocument(event.payload); }
  void onSelectionState(Payload event) const { captureSelection(event.payload); }
};
struct RNITTextEventEmitter : EventEmitter {
  void onLinkPress(Payload event) const { captureDocument(event.payload); }
};
}
}

static inline UIColor *RCTUIColorFromSharedColor(UIColor *color) { return color; }
static inline NSString *RCTNSStringFromString(const std::string &value) {
  return [NSString stringWithUTF8String:value.c_str()];
}

@protocol RCTComponentViewProtocol <NSObject>
@end

@protocol RCTRNITTextInputViewProtocol <NSObject>
@end

@interface RCTViewComponentView : UIView <RCTComponentViewProtocol> {
@protected
  facebook::react::Props::Shared _props;
  std::shared_ptr<const facebook::react::EventEmitter> _eventEmitter;
}
@property (nonatomic, strong) UIView *contentView;
@property (nonatomic, readonly) NSArray<NSDictionary *> *documentEvents;
@property (nonatomic, readonly) NSArray<NSDictionary *> *inputEvents;
@property (nonatomic, readonly) NSArray<NSDictionary *> *selectionEvents;
- (void)updateProps:(facebook::react::Props::Shared const &)props oldProps:(facebook::react::Props::Shared const &)oldProps;
- (void)updateLayoutMetrics:(facebook::react::LayoutMetrics const &)layoutMetrics
           oldLayoutMetrics:(facebook::react::LayoutMetrics const &)oldLayoutMetrics;
- (void)prepareForRecycle;
@end

static inline void RCTRNITTextInputHandleCommand(id view, NSString const *command, NSArray const *args) {}
