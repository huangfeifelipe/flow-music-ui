#import <Foundation/Foundation.h>

// The index contains only metadata for the directory picked by the user.
// It lives in memory and is touched on one dedicated queue, never on the
// playback queue. Recheck the directory and file modification times per song.
@interface LyricLibrary : NSObject
@property(strong) NSMutableDictionary<NSURL *,NSDictionary *> *index;
@end
@implementation LyricLibrary
static NSString *const lyricKey=@"chosenLyricsBookmark";
+ (NSURL *)selected {
    NSData *data=[NSUserDefaults.standardUserDefaults dataForKey:lyricKey];
    if(!data.length)return nil;
    return [NSURL URLByResolvingBookmarkData:data options:NSURLBookmarkResolutionWithoutUI|NSURLBookmarkResolutionWithoutMounting relativeToURL:nil bookmarkDataIsStale:NULL error:nil];
}
+ (BOOL)choose:(NSURL *)dir {
    NSUserDefaults *defaults=NSUserDefaults.standardUserDefaults;
    if(!dir){[defaults removeObjectForKey:lyricKey];return YES;}
    NSNumber *local=nil;
    [dir getResourceValue:&local forKey:NSURLVolumeIsLocalKey error:nil];
    if(!local.boolValue||!dir.isFileURL)return NO;
    NSData *bookmark=[dir bookmarkDataWithOptions:NSURLBookmarkCreationMinimalBookmark includingResourceValuesForKeys:nil relativeToURL:nil error:nil];
    if(!bookmark)return NO;
    [defaults setObject:bookmark forKey:lyricKey];return YES;
}
static NSString *fold(NSString *v){
    NSString *s=[v stringByFoldingWithOptions:NSWidthInsensitiveSearch|NSCaseInsensitiveSearch locale:[NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"]];
    if([s rangeOfString:@"[一-鿿]" options:NSRegularExpressionSearch].length)
        s=[s stringByApplyingTransform:@"Traditional-Simplified" reverse:NO]?:s;
    return [[s componentsSeparatedByCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet] componentsJoinedByString:@""];
}
// Match the DJ renderer: a translation at the same instant isn't a second
// cue. Store only the second distinct start, never lyric text, in the index.
static double secondCue(NSString *s){
    if(!s.length||s.length>524288)return INFINITY;
    static NSRegularExpression *offset,*tag,*prefix;
    static dispatch_once_t once;
    dispatch_once(&once,^{
        offset=[NSRegularExpression regularExpressionWithPattern:@"\\[offset:([+-]?[0-9]+)\\]" options:NSRegularExpressionCaseInsensitive error:nil];
        tag=[NSRegularExpression regularExpressionWithPattern:@"\\[([0-9]{1,3}):([0-5][0-9])(?:[.:]([0-9]{1,3}))?\\]" options:0 error:nil];
        prefix=[NSRegularExpression regularExpressionWithPattern:@"^(?:\\s*\\[[^\\]]*\\])+\\s*" options:0 error:nil];
    });
    NSTextCheckingResult *off=[offset firstMatchInString:s options:0 range:NSMakeRange(0,s.length)];
    double delta=off?[s substringWithRange:[off rangeAtIndex:1]].doubleValue:0;
    if(!isfinite(delta))return INFINITY;
    __block double first=INFINITY,second=INFINITY;
    __block NSUInteger rows=0;
    [s enumerateSubstringsInRange:NSMakeRange(0,s.length) options:NSStringEnumerationByLines usingBlock:^(NSString *line,NSRange range,NSRange enclosing,BOOL *stop){
        if(++rows>5000){*stop=YES;return;}
        if(![line containsString:@"["])return;
        if([line hasPrefix:@"\uFEFF"])line=[line substringFromIndex:1];
        NSRange full=NSMakeRange(0,line.length);
        NSRange head=[prefix rangeOfFirstMatchInString:line options:0 range:full];
        if(head.location!=0||head.length==line.length)return;
        __block NSInteger count=0;
        [tag enumerateMatchesInString:line options:0 range:head usingBlock:^(NSTextCheckingResult *hit,NSMatchingFlags flags,BOOL *done){
            if(!hit||++count>16){*done=YES;return;}
            double ms=60000*[line substringWithRange:[hit rangeAtIndex:1]].integerValue+
                      1000*[line substringWithRange:[hit rangeAtIndex:2]].integerValue;
            NSRange f=[hit rangeAtIndex:3];
            if(f.location!=NSNotFound)ms+=[line substringWithRange:f].integerValue*(f.length==1?100:f.length==2?10:1);
            ms=MAX(0.,ms-delta);
            if(ms<first){second=first;first=ms;}
            else if(ms>first&&ms<second)second=ms;
        }];
        if(second==1)*stop=YES;
    }];
    return second/1000.;
}
static BOOL timedForDuration(NSString *s,double duration){
    double at=secondCue(s);
    return isfinite(at)&&(!(duration>0)||at<duration);
}
static inline BOOL timed(NSString *s){return timedForDuration(s,0);}

// A credited guest can be in the artist field or a trailing (feat. ...)
// title credit. Never drop a name, reorder artists or strip version labels.
static NSArray *creditPair(NSString *title,NSString *artist){
    NSRange r=[title rangeOfString:@"[（(](?:feat\\.|ft\\.|featuring)([^()（）]+)[）)]$" options:NSRegularExpressionSearch];
    if(r.location!=NSNotFound&&r.location>0){
        NSString *guest=[[title substringWithRange:r] stringByReplacingOccurrencesOfString:@"^[（(](?:feat\\.|ft\\.|featuring)|[）)]$" withString:@"" options:NSRegularExpressionSearch range:NSMakeRange(0,r.length)];
        title=[title substringToIndex:r.location];
        artist=[artist stringByAppendingFormat:@"/%@",guest];
    }
    return @[title,[artist componentsSeparatedByCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@"/、&"]]];
}
static NSString *releaseName(NSString *album){
    return [album hasSuffix:@"-single"]&&album.length>7?[album substringToIndex:album.length-7]:album;
}
static NSString *readLRC(NSURL *u){
    NSNumber *bytes=nil,*file=nil,*link=nil;
    [u removeAllCachedResourceValues];
    [u getResourceValue:&bytes forKey:NSURLFileSizeKey error:nil];
    [u getResourceValue:&file forKey:NSURLIsRegularFileKey error:nil];
    [u getResourceValue:&link forKey:NSURLIsSymbolicLinkKey error:nil];
    if(!file.boolValue||link.boolValue||!bytes||bytes.unsignedLongLongValue>524288)return nil;
    NSData *d=[NSData dataWithContentsOfURL:u options:0 error:nil];
    if(!d.length||d.length>524288)return nil;
    NSString *text=[[NSString alloc] initWithData:d encoding:NSUTF8StringEncoding];
    if(!text&&d.length>=2){
        const unsigned char *b=d.bytes;
        if((b[0]==255&&b[1]==254)||(b[0]==254&&b[1]==255))
            text=[[NSString alloc] initWithData:d encoding:NSUTF16StringEncoding];
    }
    return text;
}
static NSDictionary *metadata(NSString *text,NSString *file,NSDate *date){
    double second=secondCue(text);
    if(!isfinite(second))return @{@"date":date};
    NSMutableDictionary *data=[@{@"date":date,@"file":fold(file),@"second":@(second)} mutableCopy];
    static NSRegularExpression *tags;
    static dispatch_once_t once;
    dispatch_once(&once,^{
        tags=[NSRegularExpression regularExpressionWithPattern:@"\\[(ti|ar|al|length):([^\\]\\r\\n]{1,300})\\]" options:NSRegularExpressionCaseInsensitive error:nil];
    });
    for(NSTextCheckingResult *hit in [tags matchesInString:text options:0 range:NSMakeRange(0,MIN(4096,text.length))]){
        NSString *key=[text substringWithRange:[hit rangeAtIndex:1]].lowercaseString;
        NSString *v=fold([text substringWithRange:[hit rangeAtIndex:2]]);
        if(v.length){
            if(data[key]&&![data[key] isEqual:v])return @{@"date":date};
            data[key]=v;
        }
    }
    return data;
}
- (NSDictionary *)match:(NSURL *)dir name:(NSString *)name artist:(NSString *)artist album:(NSString *)album duration:(double)duration {
    if(!dir||!dir.isFileURL)return @{};
    NSString *ti=fold(name),*ar=fold(artist),*al=fold(album);
    if(!ti.length||!ar.length)return @{};
    NSArray *keys=@[NSURLIsRegularFileKey,NSURLIsSymbolicLinkKey,NSURLContentModificationDateKey,NSURLIsDirectoryKey,NSURLIsPackageKey];
    BOOL isDir=NO;
    if(![NSFileManager.defaultManager fileExistsAtPath:dir.path isDirectory:&isDir]||!isDir)return @{@"unavailable":@YES};
    __block BOOL failed=NO;
    NSDirectoryEnumerator *scan=[NSFileManager.defaultManager enumeratorAtURL:dir includingPropertiesForKeys:keys options:NSDirectoryEnumerationSkipsHiddenFiles errorHandler:^BOOL(NSURL *u,NSError *e){failed=YES;return YES;}];
    NSString *forward=[NSString stringWithFormat:@"%@-%@",ar,ti],*reverse=[NSString stringWithFormat:@"%@-%@",ti,ar];
    NSArray *credits=creditPair(ti,ar);
    NSMutableDictionary *next=[NSMutableDictionary dictionary];
    NSInteger top=-1;BOOL tie=NO;NSURL *winner=nil;
    NSUInteger files=0;
    for(NSURL *u in scan){@autoreleasepool {
        if(++files>25000||next.count>=5000)return @{@"ambiguous":@YES};
        NSDictionary *info=[u resourceValuesForKeys:keys error:nil];
        if(!info||[info[NSURLIsSymbolicLinkKey] boolValue]||[info[NSURLIsPackageKey] boolValue]){[scan skipDescendants];continue;}
        if(![info[NSURLIsRegularFileKey] boolValue]||![u.pathExtension.lowercaseString isEqual:@"lrc"])continue;
        NSDate *stamp=info[NSURLContentModificationDateKey]?:NSDate.date;
        NSDictionary *m=self.index[u];
        if(![m[@"date"] isEqual:stamp])m=metadata(readLRC(u),u.lastPathComponent.stringByDeletingPathExtension,stamp);
        next[u]=m;
        if(!m[@"file"]||(duration>0&&[m[@"second"] doubleValue]>=duration))continue;
        BOOL pair=[forward isEqual:m[@"file"]]||[reverse isEqual:m[@"file"]];
        if(!pair&&!(m[@"ar"]&&(m[@"ti"]||[ti isEqual:m[@"file"]])))continue;
        BOOL exact=(!m[@"ti"]||[ti isEqual:m[@"ti"]])&&(!m[@"ar"]||[ar isEqual:m[@"ar"]]);
        if(!exact&&(!m[@"ti"]||!m[@"ar"]||![credits isEqual:creditPair(m[@"ti"],m[@"ar"])]))continue;
        if(al.length&&m[@"al"]&&![releaseName(al) isEqual:releaseName(m[@"al"])])continue;
        if(m[@"length"]&&![m[@"length"] rangeOfString:@"^[0-9]{1,3}:[0-5][0-9](?:\\.[0-9]{1,3})?$" options:NSRegularExpressionSearch].length)continue;
        NSArray *clock=[m[@"length"] componentsSeparatedByString:@":"];
        double sec=clock.count==2?[clock[0] doubleValue]*60+[clock[1] doubleValue]:0;
        if(sec>0&&duration>0&&fabs(sec-duration)>3)continue;
        if(!exact&&!(al.length&&m[@"al"])&&!(sec>0&&duration>0))continue;
        NSInteger score=(al.length&&m[@"al"]?8:0)+(sec>0&&duration>0?4:0)+(m[@"ti"]&&m[@"ar"]?2:0)+(exact?1:0);
        if(score==top)tie=YES;
        if(score>top){tie=NO;top=score;winner=u;}
    }}
    self.index=next;
    if(tie)return @{@"ambiguous":@YES};
    if(!winner)return failed?@{@"unavailable":@YES}:@{};
    NSString *result=readLRC(winner);
    // Revalidate in case the file was replaced during directory enumeration.
    NSDictionary *current=metadata(result,winner.lastPathComponent.stringByDeletingPathExtension,next[winner][@"date"]);
    if(![current isEqual:next[winner]]){
        [self.index removeObjectForKey:winner];
        return @{};
    }
    return result?@{@"text":result}:@{};
}
@end
