#import "LyricLibrary.h"

// Only song + artist are used to search. Never supply Music IDs, album,
// duration, library URLs, credentials, or arbitrary URLs from the web view.
static NSString *flowField(id v){
    if(![v isKindOfClass:NSString.class]||[v length]>300)return @"";
    return [v stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
}
static NSURL *flowSearchURL(NSString *title,NSString *artist){
    for(NSString *s in @[flowField(title),flowField(artist)]){
        if(!s.length||[s rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].length||
           [s containsString:@"://"]||[s containsString:@"@"]||[s hasPrefix:@"/"]||
           [s hasPrefix:@"~/"]||[s containsString:@"\\"])return nil;
    }
    NSURLComponents *url=[NSURLComponents componentsWithString:@"https://lrclib.net/api/v2/search"];
    url.queryItems=@[[NSURLQueryItem queryItemWithName:@"track_name" value:flowField(title)],
                     [NSURLQueryItem queryItemWithName:@"artist_name" value:flowField(artist)]];
    url.percentEncodedQuery=[url.percentEncodedQuery stringByReplacingOccurrencesOfString:@"+" withString:@"%2B"];
    return url.URL;
}
static BOOL flowNumber(id v){
    return [v isKindOfClass:NSNumber.class]&&CFGetTypeID((__bridge CFTypeRef)v)!=CFBooleanGetTypeID();
}
// Some catalogs index only one script. Retry on a miss, then verify the
// returned credits against the original Music metadata using fold().
static NSURL *otherScriptURL(NSString *title,NSString *artist){
    NSString *joined=[title stringByAppendingString:artist];
    if(![joined rangeOfString:@"[一-鿿]" options:NSRegularExpressionSearch].length)return nil;
    BOOL reverse=[[joined stringByApplyingTransform:@"Traditional-Simplified" reverse:NO] isEqual:joined];
    NSString *t=[title stringByApplyingTransform:@"Traditional-Simplified" reverse:reverse];
    NSString *a=[artist stringByApplyingTransform:@"Traditional-Simplified" reverse:reverse];
    if(!t||!a||([t isEqual:title]&&[a isEqual:artist]))return nil;
    return flowSearchURL(t,a);
}
static NSInteger flowRank(NSDictionary *entry, NSString *title,NSString *artist,NSString *album,double duration){
    if(![entry isKindOfClass:NSDictionary.class]||!flowNumber(entry[@"id"])||
       !flowNumber(entry[@"duration"])||![entry[@"instrumental"] isEqual:@NO])return -1;
    NSNumber *key=entry[@"id"];
    if(key.longLongValue<=0||key.longLongValue!=key.doubleValue)return -1;
    double delta=fabs([entry[@"duration"] doubleValue]-duration);
    if(!isfinite(delta)||duration<=0||delta>2)return -1;
    NSString *ti=fold(flowField(entry[@"trackName"])),*ar=fold(flowField(entry[@"artistName"]));
    if(!ti.length||!ar.length)return -1;
    NSString *target=fold(title),*by=fold(artist);
    BOOL exact=[ti isEqual:target]&&[ar isEqual:by];
    if(!exact&&![creditPair(ti,ar) isEqual:creditPair(target,by)])return -1;
    NSString *al=releaseName(fold(flowField(entry[@"albumName"])));
    NSString *wanted=releaseName(fold(album));
    // Reject conflicting releases. A missing album is acceptable only on an
    // exact title/artist match with a matching playback length.
    if(al.length&&wanted.length&&![al isEqual:wanted])return -1;
    if(!exact&&(!al.length||!wanted.length))return -1;
    BOOL sameRelease=al.length&&[fold(flowField(entry[@"albumName"])) isEqual:fold(album)];
    return (exact?16:0)+(sameRelease?8:al.length&&wanted.length?4:0)+(delta<=.5?2:delta<=1?1:0);
}
static NSDictionary *flowPick(id records,NSString *title,NSString *artist,NSString *album,double duration){
    if(![records isKindOfClass:NSArray.class]||[records count]>20)return @{@"online":@"offline"};
    NSInteger best=-1;NSNumber *winner=nil;BOOL tie=NO;
    for(NSDictionary *r in records){
        NSInteger score=flowRank(r,title,artist,album,duration);
        if(score<0||![r[@"hasSyncedLyrics"] isEqual:@YES])continue;
        if(score==best&&![winner isEqual:r[@"id"]])tie=YES;
        if(score>best){winner=r[@"id"];best=score;tie=NO;}
    }
    if(tie)return @{@"online":@"ambiguous"};
    return winner?@{@"id":winner}:@{@"online":@"missing"};
}
static NSDictionary *flowValidate(id obj,NSNumber *key,NSString *title,NSString *artist,NSString *album,double duration){
    if(flowRank(obj,title,artist,album,duration)<0||![obj[@"id"] isEqual:key])return @{@"online":@"missing"};
    NSString *lrc=obj[@"syncedLyrics"];
    if(![lrc isKindOfClass:NSString.class]||lrc.length>262144||!timedForDuration(lrc,duration))
        return @{@"online":@"missing"};
    return @{@"online":@"match",@"text":lrc};
}

typedef void (^FlowLyricsReply)(NSDictionary *);
typedef void (^FlowJSONReply)(id,NSString *);
@interface FlowLRCLIB : NSObject <NSURLSessionDataDelegate>
@property(strong) dispatch_queue_t queue;
@property(strong) NSURLSession *session;
@property(strong) NSURLSessionDataTask *task;
@property(strong) NSMutableData *data;
@property(copy) FlowJSONReply reply;
@property double blockedUntil, nextAllowed;
@property NSUInteger generation;
@end

@implementation FlowLRCLIB
- (instancetype)initWithQueue:(dispatch_queue_t)q {
    if((self=[super init])){
        _queue=q;
        NSURLSessionConfiguration *cfg=NSURLSessionConfiguration.ephemeralSessionConfiguration;
        cfg.URLCache=nil;cfg.HTTPCookieStorage=nil;cfg.URLCredentialStorage=nil;
        cfg.HTTPShouldSetCookies=NO;cfg.requestCachePolicy = NSURLRequestReloadIgnoringLocalCacheData;
        cfg.timeoutIntervalForRequest=6;cfg.timeoutIntervalForResource=10;
        cfg.HTTPMaximumConnectionsPerHost=1;
        NSOperationQueue *callbacks=[NSOperationQueue new];
        callbacks.maxConcurrentOperationCount=1;callbacks.underlyingQueue=q;
        _session=[NSURLSession sessionWithConfiguration:cfg delegate:self delegateQueue:callbacks];
    }
    return self;
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task
 willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request
 completionHandler:(void (^)(NSURLRequest *))completion {completion(nil);}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)chunk {
    if(task!=self.task)return;
    if(self.data.length+chunk.length>1048576){[task cancel];return;}
    [self.data appendData:chunk];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error {
    if(task!=self.task)return;
    FlowJSONReply done=self.reply;NSData *data=self.data;
    self.task=nil;self.data=nil;self.reply=nil;
    NSHTTPURLResponse *http=(NSHTTPURLResponse *)task.response;
    if(error||![http isKindOfClass:NSHTTPURLResponse.class]){done(nil,@"offline");return;}
    if(http.statusCode==429||http.statusCode==503){
        NSString *raw=[http valueForHTTPHeaderField:@"Retry-After"];
        double wait=raw.doubleValue;
        if(wait<=0&&raw.length){
            NSDateFormatter *fmt=[NSDateFormatter new];fmt.locale=[NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];
            fmt.dateFormat=@"EEE',' dd MMM yyyy HH':'mm':'ss z";wait=[[fmt dateFromString:raw] timeIntervalSinceNow];
        }
        self.blockedUntil=NSProcessInfo.processInfo.systemUptime+MAX(1,wait>0?wait:60);
        done(nil,@"limited");return;
    }
    if(http.statusCode==404){done(nil,@"missing");return;}
    if(http.statusCode!=200||![http.MIMEType.lowercaseString isEqual:@"application/json"]||!data.length){
        done(nil,@"offline");return;
    }
    id obj=[NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    done(obj,obj?nil:@"offline");
}
- (void)fetch:(NSURL *)url reply:(FlowJSONReply)reply {
    NSMutableURLRequest *req=[NSMutableURLRequest requestWithURL:url];
    [req setValue:@"application/json" forHTTPHeaderField:@"Accept"];
    NSString *version=[NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleShortVersionString"]?:@"0.3.8";
    [req setValue:[NSString stringWithFormat:@"Flow v%@ (https://api.github.com/repositories/1517292978)",version] forHTTPHeaderField:@"User-Agent"];
    self.data=[NSMutableData data];self.reply=reply;
    self.task=[self.session dataTaskWithRequest:req];
    [self.task resume];
}
// All state, including delegate callbacks, lives on the serial readers queue.
- (void)cancel {
    dispatch_async(self.queue,^{
        self.generation++;[self.task cancel];self.task=nil;self.reply=nil;self.data=nil;
    });
}
- (void)lookupTitle:(NSString *)title artist:(NSString *)artist album:(NSString *)album duration:(double)seconds
            current:(BOOL (^)(void))current completion:(FlowLyricsReply)complete {
    NSURL *url=flowSearchURL(title,artist);
    if(!url||!isfinite(seconds)||seconds<1||seconds>3600){complete(@{@"online":@"missing"});return;}
    NSUInteger generation=++self.generation;
    double wait=MAX(.4,self.nextAllowed-NSProcessInfo.processInfo.systemUptime);
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(wait*NSEC_PER_SEC)),self.queue,^{
        if(generation!=self.generation||!current())return;
        double now=NSProcessInfo.processInfo.systemUptime;
        if(self.blockedUntil>now){complete(@{@"online":@"limited"});return;}
        self.nextAllowed=now+2.5;
        void (^resolve)(id,NSString *)=^(id records,NSString *error){
            if(generation!=self.generation||!current())return;
            if(error){complete(@{@"online":error});return;}
            NSDictionary *pick=flowPick(records,title,artist,album,seconds);
            NSNumber *key=pick[@"id"];
            if(!key){complete(pick);return;}
            NSString *address=[NSString stringWithFormat:@"https://lrclib.net/api/get/%lld",key.longLongValue];
            [self fetch:[NSURL URLWithString:address] reply:^(id obj,NSString *failure){
                if(generation!=self.generation||!current())return;
                complete(failure?@{@"online":failure}:flowValidate(obj,key,title,artist,album,seconds));
            }];
        };
        [self fetch:url reply:^(id records,NSString *error){
            if(generation!=self.generation||!current())return;
            if(!error&&[flowPick(records,title,artist,album,seconds)[@"online"] isEqual:@"missing"]){
                NSURL *alternative=otherScriptURL(title,artist);
                if(alternative){[self fetch:alternative reply:resolve];return;}
            }
            resolve(records,error);
        }];
    });
}
@end
