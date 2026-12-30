#import <CoreText/CoreText.h>

// Render a transient bitmap of just the characters in the current title.
// Do not install, activate, embed or export a font. WebKit can use its own
// fonts if the system does not have this optional handwriting face.
static CTFontRef flowPen(void){
    static CTFontRef face=NULL;
    static dispatch_once_t token;
    dispatch_once(&token,^{
        NSFont *available=[NSFont fontWithName:@"LingWaiSC-Medium" size:210];
        if(available){face=(CTFontRef)CFRetain((__bridge CFTypeRef)available);return;}
    });
    return face;
}
static NSString *titleImage(NSString *name){
    if(name.length>90)return nil;
    NSMutableString *letters=[NSMutableString string];
    for(NSUInteger k=0;k<name.length;k++){
        unichar c=[name characterAtIndex:k];
        if(c>=0x3400&&c<=0x9fff)[letters appendFormat:@"%C",c];
    }
    if(!letters.length||letters.length>36)return nil;
    CTFontRef face=flowPen();if(!face)return nil;
    NSUInteger n=letters.length;
    CGGlyph glyphs[36];unichar chars[36];CGPoint points[36];
    [letters getCharacters:chars range:NSMakeRange(0,n)];
    if(!CTFontGetGlyphsForCharacters(face,chars,glyphs,n))return nil;
    size_t w=256*MIN(n,6),h=256*((n+5)/6);
    CGColorSpaceRef space=CGColorSpaceCreateDeviceRGB();
    CGContextRef ctx=CGBitmapContextCreate(NULL,w,h,8,w*4,space,(CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGColorSpaceRelease(space);if(!ctx)return nil;
    CGContextSetRGBFillColor(ctx,1.,.947,.86,1.);
    for(NSUInteger k=0;k<n;k++){
        CGRect rect=CTFontGetBoundingRectsForGlyphs(face,kCTFontOrientationHorizontal,&glyphs[k],NULL,1);
        points[k]=CGPointMake(128+256*(k%6)-CGRectGetMidX(rect),h-128-256*(k/6)-CGRectGetMidY(rect));
    }
    CTFontDrawGlyphs(face,glyphs,points,n,ctx);
    CGImageRef rendered=CGBitmapContextCreateImage(ctx);CGContextRelease(ctx);
    if(!rendered)return nil;
    NSBitmapImageRep *rep=[[NSBitmapImageRep alloc] initWithCGImage:rendered];CGImageRelease(rendered);
    NSData *png=[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
    return png.length?[@"data:image/png;base64," stringByAppendingString:[png base64EncodedStringWithOptions:0]]:nil;
}
