#import <UIKit/UIKit.h>

@interface RNITTextView : UITextView
@property (nonatomic) CGFloat verticalInsets;
@property (nonatomic, copy) void (^onHeightChange)(CGFloat height);
@property (nonatomic, copy) void (^onCompositionEnd)(void);
- (void)invalidateSelectionFrom:(NSRange)previous;
- (void)resetMeasuredHeight;
@end
