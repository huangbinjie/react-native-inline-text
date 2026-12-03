#import "RNITTextStorage.h"
#import <CoreText/CoreText.h>

NSString *const RNITStyleAttribute = @"RNITInlineStyle";
NSString *const RNITBackgroundAttribute = @"RNITInlineBackground";
NSString *const RNITLinkAttribute = @"RNITLink";
NSString *const RNITAtomicAttribute = @"RNITAtomic";
NSString *const RNITIdentityAttribute = @"RNITIdentity";
NSString *const RNITLineHeightAttribute = @"RNITLineHeight";

NSDictionary *RNITDecodeObject(NSString *json) {
  if (json.length == 0) return nil;
  id value = [NSJSONSerialization JSONObjectWithData:[json dataUsingEncoding:NSUTF8StringEncoding]
                                             options:0 error:NULL];
  return [value isKindOfClass:NSDictionary.class] ? value : nil;
}

NSString *RNITEncodeObject(NSDictionary *object) {
  NSData *data = [NSJSONSerialization dataWithJSONObject:object options:0 error:NULL];
  return [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
}

static NSArray<NSString *> *RNITBooleanStyles(void) {
  return @[@"bold", @"italic", @"underline", @"strikethrough", @"superscript", @"subscript"];
}

static BOOL RNITIsHexColor(id value) {
  if (![value isKindOfClass:NSString.class]) return NO;
  NSString *color = value;
  if ((color.length != 7 && color.length != 9) || ![color hasPrefix:@"#"]) return NO;
  NSCharacterSet *hex = [NSCharacterSet characterSetWithCharactersInString:@"0123456789abcdefABCDEF"];
  return [color rangeOfCharacterFromSet:hex.invertedSet options:0
                                  range:NSMakeRange(1, color.length - 1)].location == NSNotFound;
}

static BOOL RNITIsNumber(id value) {
  return [value isKindOfClass:NSNumber.class] &&
      CFGetTypeID((__bridge CFTypeRef)value) != CFBooleanGetTypeID();
}

static NSDictionary<NSString *, NSNumber *> *RNITFontWeights(void) {
  return @{
    @"100": @(UIFontWeightUltraLight), @"200": @(UIFontWeightThin), @"300": @(UIFontWeightLight),
    @"400": @(UIFontWeightRegular), @"500": @(UIFontWeightMedium), @"600": @(UIFontWeightSemibold),
    @"700": @(UIFontWeightBold), @"800": @(UIFontWeightHeavy), @"900": @(UIFontWeightBlack),
    @"normal": @(UIFontWeightRegular), @"bold": @(UIFontWeightBold)
  };
}

static NSDictionary<NSString *, NSNumber *> *RNITTextAlignments(void) {
  return @{
    @"auto": @(NSTextAlignmentNatural), @"left": @(NSTextAlignmentLeft), @"center": @(NSTextAlignmentCenter),
    @"right": @(NSTextAlignmentRight), @"justify": @(NSTextAlignmentJustified)
  };
}

static NSDictionary *RNITValidateStyle(id value, BOOL allowsClear, BOOL allowsParagraphStyle) {
  if (![value isKindOfClass:NSDictionary.class]) return nil;
  NSDictionary *object = value;
  for (NSString *key in object) {
    id field = object[key];
    BOOL booleanStyle = [RNITBooleanStyles() containsObject:key];
    BOOL positiveNumber = [key isEqualToString:@"fontSize"] ||
        (allowsParagraphStyle && [key isEqualToString:@"lineHeight"]);
    BOOL spacing = [key isEqualToString:@"letterSpacing"];
    BOOL color = [key isEqualToString:@"color"] || [key isEqualToString:@"backgroundColor"];
    BOOL fontFamily = [key isEqualToString:@"fontFamily"];
    BOOL fontWeight = [key isEqualToString:@"fontWeight"];
    BOOL alignment = allowsParagraphStyle && [key isEqualToString:@"textAlign"];
    if (!(booleanStyle || positiveNumber || spacing || color || fontFamily || fontWeight || alignment)) return nil;

    if (allowsClear && field == NSNull.null) continue;
    if (booleanStyle) {
      if (![field isKindOfClass:NSNumber.class] ||
          CFGetTypeID((__bridge CFTypeRef)field) != CFBooleanGetTypeID()) return nil;
    } else if (positiveNumber || spacing) {
      if (!RNITIsNumber(field) || !isfinite([field doubleValue]) ||
          (positiveNumber && [field doubleValue] <= 0)) return nil;
    } else if (color) {
      if (!RNITIsHexColor(field)) return nil;
    } else {
      if (![field isKindOfClass:NSString.class] || [field length] == 0) return nil;
      if (fontWeight && !RNITFontWeights()[field]) return nil;
      if (alignment && !RNITTextAlignments()[field]) return nil;
    }
  }
  return object;
}

NSDictionary *RNITDecodeStyle(id value, BOOL allowsClear) {
  return RNITValidateStyle(value, allowsClear, NO);
}

NSDictionary *RNITDecodeDefaultStyle(id value) {
  return RNITValidateStyle(value, NO, YES);
}

static BOOL RNITIsTextBoundary(NSString *text, NSUInteger index) {
  return index == 0 || index == text.length ||
      !CFStringIsSurrogateLowCharacter([text characterAtIndex:index]);
}

NSRange RNITDecodeRange(id value, NSString *text) {
  NSRange invalid = NSMakeRange(NSNotFound, 0);
  if (![value isKindOfClass:NSDictionary.class]) return invalid;
  NSDictionary *range = value;
  if (!RNITIsNumber(range[@"start"]) || !RNITIsNumber(range[@"end"])) return invalid;
  double start = [range[@"start"] doubleValue];
  double end = [range[@"end"] doubleValue];
  if (start < 0 || end < start || end > text.length || floor(start) != start || floor(end) != end) return invalid;
  if (!RNITIsTextBoundary(text, (NSUInteger)start) || !RNITIsTextBoundary(text, (NSUInteger)end)) return invalid;
  return NSMakeRange((NSUInteger)start, (NSUInteger)(end - start));
}

NSDictionary *RNITEncodeRange(NSRange range) {
  return @{@"start": @(range.location), @"end": @(NSMaxRange(range))};
}

NSDictionary *RNITStyleByApplyingPatch(NSDictionary *style, NSDictionary *patch) {
  NSMutableDictionary *result = [style mutableCopy];
  for (NSString *key in patch) {
    if (patch[key] == NSNull.null) {
      [result removeObjectForKey:key];
    } else {
      result[key] = patch[key];
    }
  }
  return result;
}

NSDictionary *RNITDefaultStyle(NSDictionary *style) {
  return RNITStyleByApplyingPatch(
      @{@"fontSize": @16, @"bold": @NO, @"italic": @NO, @"underline": @NO, @"strikethrough": @NO,
        @"superscript": @NO, @"subscript": @NO}, style);
}

static uint32_t RNITColorRGBA(NSString *hex) {
  uint32_t color = (uint32_t)strtoul(hex.UTF8String + 1, NULL, 16);
  return hex.length == 7 ? (color << 8) | 0xFF : color;
}

static UIColor *RNITColor(NSString *hex) {
  uint32_t color = RNITColorRGBA(hex);
  return [UIColor colorWithRed:((color >> 24) & 255) / 255.0
                         green:((color >> 16) & 255) / 255.0
                          blue:((color >> 8) & 255) / 255.0
                         alpha:(color & 255) / 255.0];
}

static CGFloat RNITWeight(UIFont *font) {
  NSDictionary *traits = CFBridgingRelease(CTFontCopyTraits((__bridge CTFontRef)font));
  return [traits[(__bridge NSString *)kCTFontWeightTrait] doubleValue];
}

static BOOL RNITIsItalic(UIFont *font) {
  return (font.fontDescriptor.symbolicTraits & UIFontDescriptorTraitItalic) != 0;
}

static UIFont *RNITFont(NSDictionary *style) {
  CGFloat size = [style[@"fontSize"] doubleValue];
  NSString *family = style[@"fontFamily"];
  UIFont *namedFace = family ? [UIFont fontWithName:family size:size] : nil;
  // UIFont may accept a family as an alias for its regular face. Treat an
  // explicit PostScript name as the starting face for further formatting.
  BOOL explicitFace = [namedFace.fontName isEqualToString:family];
  NSNumber *declaredWeight = style[@"fontWeight"] ? RNITFontWeights()[style[@"fontWeight"]] : nil;
  CGFloat weight = declaredWeight ? declaredWeight.doubleValue : explicitFace ? RNITWeight(namedFace) : UIFontWeightRegular;
  if ([style[@"bold"] boolValue]) weight = MAX(weight, UIFontWeightBold);
  BOOL italic = [style[@"italic"] boolValue] || (explicitFace && RNITIsItalic(namedFace));

  UIFont *font;
  if (explicitFace && !declaredWeight && ![style[@"bold"] boolValue] && italic == RNITIsItalic(namedFace)) {
    font = namedFace;
  } else {
    NSString *resolvedFamily = namedFace.familyName ?: family;
    CGFloat bestDistance = CGFLOAT_MAX;
    for (NSString *name in resolvedFamily ? [UIFont fontNamesForFamilyName:resolvedFamily] : @[]) {
      UIFont *candidate = [UIFont fontWithName:name size:size];
      CGFloat distance = fabs(RNITWeight(candidate) - weight) + (RNITIsItalic(candidate) == italic ? 0 : 0.001);
      if (distance < bestDistance) {
        bestDistance = distance;
        font = candidate;
      }
    }
  }
  if (!font) font = namedFace ?: [UIFont systemFontOfSize:size weight:weight];
  if (italic && !RNITIsItalic(font)) {
    UIFontDescriptor *descriptor = font.fontDescriptor;
    UIFontDescriptor *italicDescriptor = [descriptor fontDescriptorWithSymbolicTraits:
        descriptor.symbolicTraits | UIFontDescriptorTraitItalic];
    UIFont *italicFont = italicDescriptor ? [UIFont fontWithDescriptor:italicDescriptor size:size] : nil;
    // Some custom families only ship upright faces. Slant that face without
    // substituting a different family or weight.
    if (!italicFont || ![italicFont.familyName isEqualToString:font.familyName] ||
        !RNITIsItalic(italicFont) || fabs(RNITWeight(italicFont) - RNITWeight(font)) > 0.05) {
      italicDescriptor = [descriptor fontDescriptorWithMatrix:CGAffineTransformMake(1, 0, 0.25, 1, 0, 0)];
      italicFont = [UIFont fontWithDescriptor:italicDescriptor size:size];
    }
    font = italicFont;
  }
  return font;
}

NSDictionary *RNITAttributes(NSDictionary *defaults, NSDictionary *style) {
  NSDictionary *resolved = RNITStyleByApplyingPatch(defaults, style);
  UIFont *font = RNITFont(resolved);
  BOOL superscript = [resolved[@"superscript"] boolValue];
  BOOL subscript = [resolved[@"subscript"] boolValue];
  CGFloat baseline = 0;
  if (superscript || subscript) {
    baseline = font.pointSize * (superscript ? 0.34 : -0.18);
    font = [font fontWithSize:MAX(1, font.pointSize * 0.72)];
  }
  NSMutableDictionary *attributes = [@{
    NSFontAttributeName: font,
    NSForegroundColorAttributeName: resolved[@"color"] ? RNITColor(resolved[@"color"]) : UIColor.labelColor,
    RNITStyleAttribute: style
  } mutableCopy];
  if (resolved[@"letterSpacing"]) attributes[NSKernAttributeName] = resolved[@"letterSpacing"];
  if (baseline != 0) attributes[NSBaselineOffsetAttributeName] = @(baseline);
  if (resolved[@"lineHeight"]) attributes[RNITLineHeightAttribute] = resolved[@"lineHeight"];
  if (resolved[@"textAlign"]) {
    NSMutableParagraphStyle *paragraph = NSMutableParagraphStyle.new;
    paragraph.alignment = [RNITTextAlignments()[resolved[@"textAlign"]] integerValue];
    attributes[NSParagraphStyleAttributeName] = paragraph;
  }
  if (resolved[@"backgroundColor"]) attributes[RNITBackgroundAttribute] = RNITColor(resolved[@"backgroundColor"]);
  if ([resolved[@"underline"] boolValue]) attributes[NSUnderlineStyleAttributeName] = @(NSUnderlineStyleSingle);
  if ([resolved[@"strikethrough"] boolValue]) attributes[NSStrikethroughStyleAttributeName] = @(NSUnderlineStyleSingle);
  return attributes;
}

NSDictionary *RNITStyleAtIndex(NSAttributedString *text, NSUInteger index) {
  if (index >= text.length) return @{};
  return [text attribute:RNITStyleAttribute atIndex:index effectiveRange:NULL] ?: @{};
}

void RNITSetStyle(NSMutableAttributedString *text, NSRange range, NSDictionary *defaults, NSDictionary *style) {
  NSDictionary *attributes = RNITAttributes(defaults, style);
  [text beginEditing];
  [text enumerateAttributesInRange:range options:0 usingBlock:^(NSDictionary *existing, NSRange span, BOOL *stop) {
    NSMutableDictionary *updated = [attributes mutableCopy];
    updated[RNITLinkAttribute] = existing[RNITLinkAttribute];
    updated[RNITAtomicAttribute] = existing[RNITAtomicAttribute];
    updated[RNITIdentityAttribute] = existing[RNITIdentityAttribute];
    [text setAttributes:updated range:span];
  }];
  [text endEditing];
}

NSRange RNITAtomicSelection(NSAttributedString *text, NSRange selection) {
  NSUInteger start = selection.location;
  NSUInteger end = NSMaxRange(selection);
  if (start >= text.length) return selection;

  NSRange first;
  NSRange document = NSMakeRange(0, text.length);
  NSString *token = [text attribute:RNITAtomicAttribute atIndex:start longestEffectiveRange:&first inRange:document];
  if (!selection.length) {
    if (token && start > first.location) {
      NSUInteger trailing = NSMaxRange(first);
      return NSMakeRange(start - first.location <= trailing - start ? first.location : trailing, 0);
    }
    return selection;
  }

  if (token) start = first.location;
  NSRange last;
  if ([text attribute:RNITAtomicAttribute atIndex:end - 1 longestEffectiveRange:&last inRange:document]) {
    end = NSMaxRange(last);
  }
  return NSMakeRange(start, end - start);
}

NSAttributedString *RNITDecodeText(NSString *json, NSDictionary *defaults) {
  NSDictionary *object = RNITDecodeObject(json);
  NSString *text = object[@"text"];
  NSArray *styles = object[@"styles"];
  if (![text isKindOfClass:NSString.class] || ![styles isKindOfClass:NSArray.class]) return nil;

  NSMutableAttributedString *result = [[NSMutableAttributedString alloc] initWithString:text];
  NSUInteger previousEnd = 0;
  for (id item in styles) {
    if (![item isKindOfClass:NSDictionary.class]) return nil;
    NSRange range = RNITDecodeRange(item[@"range"], text);
    NSDictionary *style = RNITDecodeStyle(item[@"style"], NO);
    if (range.location == NSNotFound || range.location < previousEnd || range.length == 0 || !style) return nil;
    if (range.location > previousEnd) {
      RNITSetStyle(result, NSMakeRange(previousEnd, range.location - previousEnd), defaults, @{});
    }
    RNITSetStyle(result, range, defaults, style);
    previousEnd = NSMaxRange(range);
  }
  if (previousEnd < text.length) RNITSetStyle(result, NSMakeRange(previousEnd, text.length - previousEnd), defaults, @{});
  id annotations = object[@"annotations"];
  if (annotations && ![annotations isKindOfClass:NSArray.class]) return nil;
  for (id annotation in annotations) {
    if (![annotation isKindOfClass:NSDictionary.class]) return nil;
    NSString *kind = annotation[@"kind"];
    NSString *identifier = annotation[@"id"];
    NSRange range = RNITDecodeRange(annotation[@"range"], text);
    if (![kind isKindOfClass:NSString.class] || ![identifier isKindOfClass:NSString.class] || !identifier.length ||
        range.location == NSNotFound || !range.length) return nil;
    NSString *attribute = (@{@"link": RNITLinkAttribute, @"atomic": RNITAtomicAttribute,
                             @"identity": RNITIdentityAttribute})[kind];
    if (!attribute) return nil;
    __block BOOL overlaps = NO;
    [result enumerateAttribute:attribute inRange:range options:0 usingBlock:^(id existing, NSRange span, BOOL *stop) {
      if (existing) overlaps = *stop = YES;
    }];
    if (overlaps) return nil;
    [result addAttribute:attribute value:identifier range:range];
  }
  return result;
}

NSDictionary *RNITEncodeText(NSAttributedString *text, NSRange range) {
  NSMutableArray *styles = NSMutableArray.array;
  [text enumerateAttribute:RNITStyleAttribute inRange:range options:0
                usingBlock:^(NSDictionary *style, NSRange span, BOOL *stop) {
    if (style.count == 0) return;
    NSRange relative = NSMakeRange(span.location - range.location, span.length);
    [styles addObject:@{@"range": RNITEncodeRange(relative), @"style": style}];
  }];
  NSMutableDictionary *content = [@{@"text": [text.string substringWithRange:range], @"styles": styles} mutableCopy];
  NSMutableArray *annotations = NSMutableArray.array;
  NSDictionary *kinds = @{RNITLinkAttribute: @"link", RNITAtomicAttribute: @"atomic", RNITIdentityAttribute: @"identity"};
  for (NSString *attribute in @[RNITLinkAttribute, RNITAtomicAttribute, RNITIdentityAttribute]) {
    NSString *kind = kinds[attribute];
    [text enumerateAttribute:attribute inRange:range options:0 usingBlock:^(NSString *identifier, NSRange span, BOOL *stop) {
      if (identifier) {
        NSRange relative = NSMakeRange(span.location - range.location, span.length);
        [annotations addObject:@{@"id": identifier, @"kind": kind, @"range": RNITEncodeRange(relative)}];
      }
    }];
  }
  if (annotations.count) content[@"annotations"] = annotations;
  return content;
}

NSDictionary *RNITSelectionState(NSAttributedString *text, NSRange selection, NSDictionary *defaults, NSDictionary *typingStyle) {
  NSMutableDictionary *state = NSMutableDictionary.dictionary;
  NSMutableArray *keys = [RNITBooleanStyles() mutableCopy];
  [keys addObjectsFromArray:@[@"color", @"backgroundColor", @"fontSize", @"fontFamily", @"fontWeight", @"letterSpacing"]];
  NSDictionary *firstStyle = selection.length ? RNITStyleAtIndex(text, selection.location) : typingStyle;
  for (NSString *key in keys) {
    state[key] = @{@"kind": @"uniform", @"value": firstStyle[key] ?: defaults[key] ?: NSNull.null};
  }
  if (selection.length) {
    [text enumerateAttribute:RNITStyleAttribute inRange:selection options:0
                  usingBlock:^(NSDictionary *style, NSRange range, BOOL *stop) {
      for (NSString *key in keys) {
        id first = state[key][@"value"];
        id value = style[key] ?: defaults[key] ?: NSNull.null;
        if (!first || [first isEqual:value]) continue;
        BOOL isColor = [key isEqualToString:@"color"] || [key isEqualToString:@"backgroundColor"];
        if (isColor && first != NSNull.null && value != NSNull.null &&
            RNITColorRGBA(first) == RNITColorRGBA(value)) continue;
        state[key] = @{@"kind": @"mixed"};
      }
    }];
  }
  return @{@"selection": RNITEncodeRange(selection), @"styles": state};
}
