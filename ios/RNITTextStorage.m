#import "RNITTextStorage.h"

NSString *const RNITStyleAttribute = @"RNITInlineStyle";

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
  return @[@"bold", @"italic", @"underline", @"strikethrough"];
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

NSDictionary *RNITDecodeStyle(id value, BOOL allowsClear) {
  if (![value isKindOfClass:NSDictionary.class]) return nil;
  NSDictionary *object = value;
  for (NSString *key in object) {
    id field = object[key];
    BOOL booleanStyle = [RNITBooleanStyles() containsObject:key];
    BOOL fontSize = [key isEqualToString:@"fontSize"];
    BOOL color = [key isEqualToString:@"color"] || [key isEqualToString:@"backgroundColor"];
    if (!(booleanStyle || fontSize || color)) return nil;

    if (allowsClear && field == NSNull.null) continue;
    if (booleanStyle) {
      if (![field isKindOfClass:NSNumber.class] ||
          CFGetTypeID((__bridge CFTypeRef)field) != CFBooleanGetTypeID()) return nil;
    } else if (fontSize) {
      if (!RNITIsNumber(field) || !isfinite([field doubleValue]) || [field doubleValue] <= 0) return nil;
    } else {
      if (!RNITIsHexColor(field)) return nil;
    }
  }
  return object;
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
      @{@"fontSize": @16, @"bold": @NO, @"italic": @NO, @"underline": @NO, @"strikethrough": @NO}, style);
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

NSDictionary *RNITAttributes(NSDictionary *defaults, NSDictionary *style) {
  NSDictionary *resolved = RNITStyleByApplyingPatch(defaults, style);
  CGFloat fontSize = [resolved[@"fontSize"] doubleValue];
  BOOL bold = [resolved[@"bold"] boolValue];
  BOOL italic = [resolved[@"italic"] boolValue];
  UIFont *font = [UIFont systemFontOfSize:fontSize weight:bold ? UIFontWeightBold : UIFontWeightRegular];
  if (italic) {
    UIFontDescriptor *descriptor = [font.fontDescriptor fontDescriptorWithSymbolicTraits:
        font.fontDescriptor.symbolicTraits | UIFontDescriptorTraitItalic];
    if (descriptor) font = [UIFont fontWithDescriptor:descriptor size:fontSize];
  }
  NSMutableDictionary *attributes = [@{
    NSFontAttributeName: font,
    NSForegroundColorAttributeName: resolved[@"color"] ? RNITColor(resolved[@"color"]) : UIColor.labelColor,
    RNITStyleAttribute: style
  } mutableCopy];
  if (resolved[@"backgroundColor"]) attributes[NSBackgroundColorAttributeName] = RNITColor(resolved[@"backgroundColor"]);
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
  [text setAttributes:attributes range:range];
  if (!attributes[NSBackgroundColorAttributeName]) return;

  NSCharacterSet *lineBreaks = NSCharacterSet.newlineCharacterSet;
  NSUInteger end = NSMaxRange(range);
  for (NSUInteger start = range.location; start < end;) {
    NSRange lineBreak = [text.string rangeOfCharacterFromSet:lineBreaks options:0 range:NSMakeRange(start, end - start)];
    if (lineBreak.location == NSNotFound) break;
    [text removeAttribute:NSBackgroundColorAttributeName range:lineBreak];
    start = NSMaxRange(lineBreak);
  }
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
  return @{@"text": [text.string substringWithRange:range], @"styles": styles};
}

NSDictionary *RNITSelectionState(NSAttributedString *text, NSRange selection, NSDictionary *defaults, NSDictionary *typingStyle) {
  NSMutableDictionary *state = NSMutableDictionary.dictionary;
  NSMutableArray *keys = [RNITBooleanStyles() mutableCopy];
  [keys addObjectsFromArray:@[@"color", @"backgroundColor", @"fontSize"]];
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
