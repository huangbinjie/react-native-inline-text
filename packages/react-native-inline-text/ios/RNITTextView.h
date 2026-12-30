#import <UIKit/UIKit.h>

@interface RNITTextView : UITextView
@property (nonatomic) BOOL singleLine;
@property (nonatomic) CGFloat verticalInsets;
@property (nonatomic) CGFloat preferredLineHeight;
@property (nonatomic, copy) void (^onHeightChange)(CGFloat height);
@property (nonatomic, copy) void (^onCompositionEnd)(void);
@property (nonatomic, copy) void (^onStructuralKey)(NSString *key, BOOL shifted);
@property (nonatomic, copy) void (^onHtmlPaste)(NSString *html);
@property (nonatomic, copy) void (^onLinkPress)(NSDictionary *link);
@property (nonatomic, copy) NSString *placeholder;
@property (nonatomic, strong) UIColor *placeholderTextColor;
- (void)invalidateSelectionFrom:(NSRange)previous;
- (void)resetMeasuredHeight;
- (NSDictionary *)linkAtPoint:(CGPoint)point;
@end
