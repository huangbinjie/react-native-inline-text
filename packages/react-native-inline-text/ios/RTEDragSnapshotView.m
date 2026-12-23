// huangbinjie <7148809+huangbinjie@users.noreply.github.com> · 2026-12-23 · Detached block preview.
#import <React/RCTViewManager.h>

@interface RTEDragSnapshotView : UIView
@property (nonatomic, copy) NSNumber *sourceTag;
@end

@implementation RTEDragSnapshotView

- (void)setSourceTag:(NSNumber *)sourceTag
{
  _sourceTag = [sourceTag copy];
  [self.subviews.firstObject removeFromSuperview];
  [self setNeedsLayout];
}

- (void)layoutSubviews
{
  [super layoutSubviews];
  if (self.subviews.count || !_sourceTag.integerValue) return;
  // Fabric assigns the React tag to the component UIView during mounting.
  UIView *source = [self.window viewWithTag:_sourceTag.integerValue];
  UIView *snapshot = [source snapshotViewAfterScreenUpdates:YES];
  if (!snapshot) return;
  snapshot.frame = self.bounds;
  snapshot.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
  [self addSubview:snapshot];
}
@end

@interface RTEDragSnapshotViewManager : RCTViewManager
@end

@implementation RTEDragSnapshotViewManager
RCT_EXPORT_MODULE(RTEDragSnapshotView)
RCT_EXPORT_VIEW_PROPERTY(sourceTag, NSNumber)

- (UIView *)view
{
  RTEDragSnapshotView *view = [RTEDragSnapshotView new];
  view.userInteractionEnabled = NO;
  return view;
}
@end
