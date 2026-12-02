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
struct Props { using Shared = std::shared_ptr<const Props>; };
struct RNITTextInputProps : Props {
  std::string defaultTextStyle, initialContent;
  UIColor *selectionColor = nil;
};
struct LayoutMetrics { struct { float top, bottom; } contentInsets; };
struct RNITTextInputEventEmitter {
  struct Payload { std::string payload; };
  struct Height { float height; };
  std::function<void(const std::string &)> captureDocument;
  std::function<void(const std::string &)> captureSelection;
  void onDocumentChange(Payload event) const { captureDocument(event.payload); }
  void onSelectionState(Payload event) const { captureSelection(event.payload); }
  void onContentHeight(Height) const {}
};
}
}

static inline UIColor *RCTUIColorFromSharedColor(UIColor *color) { return color; }

@protocol RCTComponentViewProtocol <NSObject>
@end

@protocol RCTRNITTextInputViewProtocol <NSObject>
@end

@interface RCTViewComponentView : UIView <RCTComponentViewProtocol> {
@protected
  facebook::react::Props::Shared _props;
  std::shared_ptr<const facebook::react::RNITTextInputEventEmitter> _eventEmitter;
}
@property (nonatomic, strong) UIView *contentView;
@property (nonatomic, readonly) NSArray<NSDictionary *> *documentEvents;
@property (nonatomic, readonly) NSArray<NSDictionary *> *selectionEvents;
- (void)updateProps:(facebook::react::Props::Shared const &)props oldProps:(facebook::react::Props::Shared const &)oldProps;
- (void)updateLayoutMetrics:(facebook::react::LayoutMetrics const &)layoutMetrics
           oldLayoutMetrics:(facebook::react::LayoutMetrics const &)oldLayoutMetrics;
- (void)prepareForRecycle;
@end

static inline void RCTRNITTextInputHandleCommand(id view, NSString const *command, NSArray const *args) {}
