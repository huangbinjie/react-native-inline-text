#import <UIKit/UIKit.h>

FOUNDATION_EXPORT NSString *const RNITStyleAttribute;
FOUNDATION_EXPORT NSString *const RNITBackgroundAttribute;
FOUNDATION_EXPORT NSString *const RNITLinkAttribute;
FOUNDATION_EXPORT NSString *const RNITAtomicAttribute;
FOUNDATION_EXPORT NSString *const RNITIdentityAttribute;
FOUNDATION_EXPORT NSString *const RNITLineHeightAttribute;

FOUNDATION_EXPORT NSDictionary *RNITDecodeObject(NSString *json);
FOUNDATION_EXPORT NSString *RNITEncodeObject(NSDictionary *object);
FOUNDATION_EXPORT NSDictionary *RNITDecodeStyle(id value, BOOL allowsClear);
FOUNDATION_EXPORT NSDictionary *RNITDecodeDefaultStyle(id value);
FOUNDATION_EXPORT NSRange RNITDecodeRange(id value, NSString *text);
FOUNDATION_EXPORT NSDictionary *RNITEncodeRange(NSRange range);

FOUNDATION_EXPORT NSDictionary *RNITDefaultStyle(NSDictionary *style);
FOUNDATION_EXPORT NSDictionary *RNITAttributes(NSDictionary *defaults, NSDictionary *style);
FOUNDATION_EXPORT NSDictionary *RNITStyleAtIndex(NSAttributedString *text, NSUInteger index);
FOUNDATION_EXPORT NSDictionary *RNITStyleByApplyingPatch(NSDictionary *style, NSDictionary *patch);
FOUNDATION_EXPORT void RNITSetStyle(NSMutableAttributedString *text, NSRange range, NSDictionary *defaults, NSDictionary *style);
FOUNDATION_EXPORT NSAttributedString *RNITDecodeText(NSString *json, NSDictionary *defaults);
FOUNDATION_EXPORT NSDictionary *RNITEncodeText(NSAttributedString *text, NSRange range);
FOUNDATION_EXPORT NSDictionary *RNITSelectionState(NSAttributedString *text, NSRange selection, NSDictionary *defaults, NSDictionary *typingStyle);
FOUNDATION_EXPORT NSRange RNITAtomicSelection(NSAttributedString *text, NSRange selection);
