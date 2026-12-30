#import <AppKit/AppKit.h>
#import "Pulse.h"
#import "Sequence.h"
#import "LyricLibrary.h"
#import "FlowLRCLIB.h"
#import "TitleInk.h"
#import <UniformTypeIdentifiers/UTType.h>
#import <UniformTypeIdentifiers/UTCoreTypes.h>
#import <WebKit/WebKit.h>
#import <ScriptingBridge/ScriptingBridge.h>
#import <ImageIO/ImageIO.h>

// The properties are implemented by Music's Scripting Bridge dictionary.
@interface SBApplication (MusicState)
- (uint32_t)playerState;
- (uint32_t)songRepeat;
- (void)setSongRepeat:(uint32_t)value;
- (BOOL)shuffleEnabled;
- (void)setShuffleEnabled:(BOOL)value;
@end
@interface SBObject (MusicValues)
- (uint32_t)specialKind;
- (uint32_t)kind;
- (NSString *)persistentID;
- (NSString *)name;
- (NSString *)artist;
- (double)duration;
@end
static NSString *stringValue(id obj) {return [obj isKindOfClass:NSString.class]?obj:@"";}
static NSNumber *seconds(id obj) {
    double s=[obj respondsToSelector:@selector(doubleValue)]?[obj doubleValue]:0;
    return @(isfinite(s)?MAX(0,s):0);
}
static id readValue(SBObject *obj,AEKeyword key) {return [[obj propertyWithCode:key] get];}
static NSString *identifier(SBObject *obj){return stringValue(readValue(obj,'pPIS'));}
static NSString *thumbnail(SBObject *track){
    if(!track)return @"";
    @try {
        SBElementArray *a=[track elementArrayWithCode:'cArt'];
        id data=readValue([a objectAtIndex:0],'pRaw');
        if([data isKindOfClass:NSAppleEventDescriptor.class])data=[data data];
        if(![data isKindOfClass:NSData.class]||[data length]>40000000)return @"";
        CGImageSourceRef src=CGImageSourceCreateWithData((__bridge CFDataRef)data,NULL);
        if(!src)return @"";
        NSDictionary *opt=@{(__bridge NSString *)kCGImageSourceCreateThumbnailFromImageAlways:@YES,
                            (__bridge NSString *)kCGImageSourceCreateThumbnailWithTransform:@YES,
                            (__bridge NSString *)kCGImageSourceThumbnailMaxPixelSize:@760};
        CGImageRef pic=CGImageSourceCreateThumbnailAtIndex(src,0,(__bridge CFDictionaryRef)opt);
        CFRelease(src);if(!pic)return @"";
        NSBitmapImageRep *rep=[[NSBitmapImageRep alloc] initWithCGImage:pic];CGImageRelease(pic);
        NSData *jpg=[rep representationUsingType:NSBitmapImageFileTypeJPEG properties:@{NSImageCompressionFactor:@.91}];
        return jpg.length?[@"data:image/jpeg;base64," stringByAppendingString:[jpg base64EncodedStringWithOptions:0]]:@"";
    } @catch(NSException *error) {return @"";}
}
@interface Flow : NSObject <NSApplicationDelegate,NSWindowDelegate,WKScriptMessageHandler,WKNavigationDelegate,SBApplicationDelegate>
@property(strong) NSWindow *window;
@property(strong) FlowPulse *pulse;
@property(strong) WKWebView *web;
@property(strong) SBApplication *music;
@property(strong) NSMutableDictionary<NSString *,SBObject *> *lists;
@property(strong) NSMutableDictionary<NSString *,NSArray<NSString *> *> *order;
@property(strong) NSString *lastID;
@property(strong) dispatch_queue_t worker,readers;
@property(strong) LyricLibrary *lyrics;
@property(strong) FlowLRCLIB *onlineLyrics;
@property(atomic) NSUInteger lyricTicket;
@property NSInteger failure;
@property(strong) FlowSequence *sequence;
@property NSUInteger timerEpoch;
@property double wakeTime,guardUntil;
@property uint32_t queueRepeat;
@property(copy) NSString *requestedPID, *requestedTID, *lastContext;
@property BOOL noContinuation;
@property(strong) NSCache<NSString *,NSString *> *artCache;
@end
@implementation Flow
- (void)applicationDidFinishLaunching:(NSNotification *)n {
    self.sequence=[FlowSequence new];
    self.lyrics=[LyricLibrary new];
    self.readers=dispatch_queue_create("local.flow.lyrics",dispatch_queue_attr_make_with_qos_class(DISPATCH_QUEUE_SERIAL,QOS_CLASS_UTILITY,0));
    self.worker=dispatch_queue_create("local.flow.music",DISPATCH_QUEUE_SERIAL);
    self.onlineLyrics=[[FlowLRCLIB alloc] initWithQueue:self.readers];
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    config.websiteDataStore=[WKWebsiteDataStore nonPersistentDataStore];
    [config.userContentController addScriptMessageHandler:self name:@"flow"];
    self.web=[[WKWebView alloc]initWithFrame:NSMakeRect(0,0,1060,626) configuration:config];
    self.web.navigationDelegate=self;
    self.web.underPageBackgroundColor=NSColor.clearColor;
    BOOL transparent=YES;
    self.window=[[NSWindow alloc]initWithContentRect:self.web.frame styleMask:
        NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskResizable|NSWindowStyleMaskMiniaturizable backing:NSBackingStoreBuffered defer:NO];
    self.window.delegate=self;self.window.releasedWhenClosed=NO;self.window.title=@"Flow × MineRadio · DJ";
    self.window.appearance=[NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
    self.window.contentMinSize=NSMakeSize(380,480);
    if(transparent){
        NSVisualEffectView *material=[[NSVisualEffectView alloc]initWithFrame:self.web.frame];
        material.blendingMode = NSVisualEffectBlendingModeBehindWindow;
        material.material=NSVisualEffectMaterialHUDWindow;
        material.state=NSVisualEffectStateActive;
        self.window.opaque=NO;
        self.window.backgroundColor=NSColor.clearColor;
        self.window.titlebarSeparatorStyle = NSTitlebarSeparatorStyleNone;
        self.window.contentView=material;
        self.web.frame=material.bounds;
        self.web.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
        [material addSubview:self.web];
    }else self.window.contentView=self.web;
    [self.window center];[self.window makeKeyAndOrderFront:nil];
    NSMenu *main=[NSMenu new],*app=[NSMenu new];
    NSMenuItem *item=[NSMenuItem new];item.submenu=app;[main addItem:item];
    [app addItemWithTitle:@"刷新歌单" action:@selector(refresh:) keyEquivalent:@"r"].target=self;
    [app addItemWithTitle:@"退出 Flow Fusion" action:@selector(terminate:) keyEquivalent:@"q"];
    NSApp.mainMenu=main;
    NSString *html=[NSString stringWithContentsOfURL:[NSBundle.mainBundle URLForResource:@"index" withExtension:@"html"] encoding:NSUTF8StringEncoding error:nil];
    if(transparent)html=[html stringByReplacingOccurrencesOfString:@"<body>" withString:@"<body class=\"fx-mac-glass\">"];
    [self.web loadHTMLString:html baseURL:nil];
}
- (void)refresh:(id)sender {[self.web evaluateJavaScript:@"window.flowRefresh?.()" completionHandler:nil];}
- (BOOL)applicationShouldHandleReopen:(NSApplication *)sender hasVisibleWindows:(BOOL)visible {
    if(!self.window)return YES;
    if(self.window.miniaturized)[self.window deminiaturize:nil];
    [self.window makeKeyAndOrderFront:nil];return NO;
}
- (void)windowWillClose:(NSNotification *)note { [NSApp terminate:self]; }
- (void)webView:(WKWebView *)v decidePolicyForNavigationAction:(WKNavigationAction *)a decisionHandler:(void(^)(WKNavigationActionPolicy))handler {
    BOOL initial=a.targetFrame.isMainFrame&&[a.request.URL.absoluteString isEqualToString:@"about:blank"]&&a.navigationType==WKNavigationTypeOther;
    handler(initial?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
- (id)eventDidFail:(const AppleEvent *)event withError:(NSError *)err {self.failure=err.code;return nil;}
- (void)emit:(NSDictionary *)payload {
    if(![NSJSONSerialization isValidJSONObject:payload])return;
    dispatch_async(dispatch_get_main_queue(),^{
        [self.web callAsyncJavaScript:@"window.flowReceive(eventData)" arguments:@{@"eventData":payload} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
    });
}
- (void)warn:(NSString *)why retry:(BOOL)retry {
    [self emit:@{@"type":@"error",@"message":why,@"retry":@(retry)}];
}
- (void)offline {
    [self.pulse stop];self.music=nil;
    [self warn:@"请先打开 Mac 的「音乐」App，再连接 Flow。" retry:YES];
}
- (void)denied {
    [self.pulse stop];self.music=nil;
    [self warn:@"未能读取「音乐」。请在系统设置的「隐私与安全性 → 自动化」中检查 Flow 对「音乐」的权限。" retry:YES];
}
- (NSString *)artFor:(SBObject *)track trackID:(NSString *)tid {
    NSString *cached=tid.length?[self.artCache objectForKey:tid]:nil;
    if(cached)return cached;
    NSString *image=thumbnail(track);
    if(tid.length&&image.length)[self.artCache setObject:image forKey:tid cost:image.length];
    return image;
}
// Playback is still owned by Music. The native timer also works when
// WebKit suspends the visualizer. All checks and controls run on worker.
- (void)cancelCheck {
    self.timerEpoch++;self.wakeTime=0;
    [self.sequence cancel];
}
- (void)checkAfter:(double)delay {
    double when=NSDate.timeIntervalSinceReferenceDate+delay;
    if(self.wakeTime && self.wakeTime<=when+.02)return;
    self.wakeTime=when;
    NSUInteger ticket=++self.timerEpoch;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(int64_t)(delay*NSEC_PER_SEC)),self.worker,^{
        @autoreleasepool {
            if(ticket!=self.timerEpoch)return;
            self.wakeTime=0;
            if(self.noContinuation||!self.music.running){[self cancelCheck];return;}
            @try{ [self sendState]; }
            @catch(NSException *exception){[self cancelCheck];}
        }
    });
}
- (void)stoppedWithTrack:(NSString *)tid playlist:(NSString *)pid {
    [self cancelCheck];
    NSString *track=self.sequence.track;
    NSString *list=self.sequence.playlist;
    NSUInteger ticket=self.timerEpoch;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,550*NSEC_PER_MSEC),self.worker,^{
        @autoreleasepool {
            if(ticket!=self.timerEpoch||self.noContinuation||!self.music.running)return;
            @try{
                self.failure=0;
                if(self.music.playerState!='kPSS'||self.failure)return;
                NSString *live=identifier([self.music propertyWithCode:'pTrk']);
                NSString *context=identifier([self.music propertyWithCode:'pPla']);
                if((live.length&&![live isEqual:track])||(context.length&&![context isEqual:list]&&![context isEqual:self.lastContext]))return;
                self.failure=0;
                if(self.music.playerState!='kPSS'||self.failure)return;
                [self handle:@{@"action":@"play",@"pid":pid,@"tid":tid,@"continuation":@YES}];
            }@catch(NSException *exception){[self cancelCheck];}
        }
    });
}
- (void)observeState:(uint32_t)p pid:(NSString *)pid tid:(NSString *)tid duration:(double)length
            position:(double)pos modes:(NSDictionary *)modes repeat:(uint32_t)repeat {
    if(self.noContinuation)return;
    double now=NSDate.timeIntervalSinceReferenceDate;
    if(p=='kPSP'&&tid.length){
        if(now<self.guardUntil){[self checkAfter:self.guardUntil-now+.02];return;}
        if(!pid.length||![self.order[pid] containsObject:tid]){[self cancelCheck];[self.sequence reset];return;}
        if(![tid isEqual:self.sequence.track]||![pid isEqual:self.sequence.playlist]||self.sequence.end)[self cancelCheck];
        self.queueRepeat=repeat;
        BOOL shuffled=[modes[@"shuffle"] boolValue];
        [self.sequence observe:pid track:tid duration:length position:pos at:now shuffled:shuffled];
        double left=length-pos;
        if(length>1)[self checkAfter:left<=3?.24:MIN(8.,left-2.)];
    }else if(p=='kPSS'){
        if(!self.sequence.end)return;
        NSString *list=self.sequence.playlist;
        NSString *next=[self.sequence takeAt:now playlist:pid track:tid mode:self.queueRepeat
                                    shuffle:self.sequence.shuffled songs:self.order[list]];
        if(next.length)[self stoppedWithTrack:next playlist:list];
        else [self cancelCheck];
    }else if(p!='kPSP'){
        // Paused, seeking or unknown state vetoes a pending continuation.
        [self cancelCheck];
    }
}
- (NSDictionary *)state {
    self.failure=0;uint32_t p=self.music.playerState;
    if(p!='kPSP')[self.pulse stop];
    if(self.failure||!p){[self denied];return nil;}
    uint32_t repeat=self.music.songRepeat;
    NSDictionary *modes=@{@"shuffle":@(self.music.shuffleEnabled),@"repeat":repeat=='kRp1'?@"one":repeat=='kAll'?@"all":@"off",
                          @"volume":seconds(readValue(self.music,'pVol')),@"mute":@([readValue(self.music,'pMut') boolValue])};
    SBObject *t=[self.music propertyWithCode:'pTrk'];
    NSString *name=stringValue(readValue(t,'pnam'));
    if(!name.length){
        [self observeState:p pid:@"" tid:@"" duration:0 position:0 modes:modes repeat:repeat];
        self.lastID=nil;return @{@"modes":modes,@"playing":@NO,@"boundary":@(p=='kPSS'||p=='kPSP'),@"pid":@"",@"elapsed":@0,@"song":NSNull.null};}
    NSString *tid=identifier(t),*artist=stringValue(readValue(t,'pArt'));
    NSString *key=[NSString stringWithFormat:@"%@/%@/%@",tid,name,artist];
    NSMutableDictionary *song=[@{@"name":name,@"id":tid,@"artist":artist,@"album":stringValue(readValue(t,'pAlb')),@"seconds":seconds(readValue(t,'pDur'))}mutableCopy];
    if(![self.lastID isEqual:key]){NSString *ink=titleImage(name);if(ink)song[@"ink"]=ink;song[@"bpm"]=seconds(readValue(t,'pBPM'));song[@"cover"]=[self artFor:t trackID:tid];self.lastID=key;}
    NSString *pid=identifier([self.music propertyWithCode:'pPla']);
    // Music can expose its library as current playlist after Play(track).
    // Only bind a known ID, never just the title or artist, and never let a
    // different playlist being browsed replace an existing playback context.
    self.lastContext=pid;
    if(!pid.length||!self.lists[pid]){
        if([tid isEqual:self.requestedTID]&&[self.order[self.requestedPID] containsObject:tid])pid=self.requestedPID;
        else if(self.sequence.playlist&&[self.order[self.sequence.playlist] containsObject:tid])pid=self.sequence.playlist;
        else if(self.order.count==1&&[self.order.allValues.firstObject containsObject:tid])pid=self.order.allKeys.firstObject;
    }
    NSNumber *position=seconds(readValue(self.music,'pPos'));
    [self observeState:p pid:pid tid:tid duration:[song[@"seconds"] doubleValue] position:position.doubleValue modes:modes repeat:repeat];
    return @{@"modes":modes,@"song":song,@"pid":pid,@"playing":@(p=='kPSP'),@"elapsed":position};
}
- (void)sendState {
    NSDictionary *s=[self state];if(s)[self emit:@{@"type":@"now",@"now":s}];
}
// A single in-flight image keeps stale requests from blocking playback commands.
- (void)readImage:(NSString *)pid trackID:(NSString *)tid {
    SBObject *pl=self.lists[pid];
    NSString *image=@"";
    NSUInteger count=0;
    @try {
        if(pl&&[identifier(pl) isEqual:pid]){
            SBElementArray *tracks=[pl elementArrayWithCode:'cTrk'];
            NSArray *ids=self.order[pid];
            if(!tid.length){
                count=tracks.count;
                if(count){
                    SBObject *first=[tracks objectAtIndex:0];
                    image=[self artFor:first trackID:identifier(first)];
                }
            }else if(ids){
                NSUInteger n=[ids indexOfObject:tid];
                if(n!=NSNotFound){
                    SBObject *song=[tracks objectAtIndex:n];
                    if([identifier(song) isEqual:tid])image=[self artFor:song trackID:tid];
                }
            }
        }
    }@catch(NSException *exception){}
    if(tid.length)[self emit:@{@"type":@"art",@"pid":pid,@"tid":tid,@"cover":image}];
    else [self emit:@{@"type":@"cover",@"pid":pid,@"count":@(count),@"cover":image}];
}
- (void)connect {
    NSRunningApplication *music=[NSRunningApplication runningApplicationsWithBundleIdentifier:@"com.apple.Music"].firstObject;
    if(!music){[self offline];return;}
    self.order=nil;self.lists=nil;
    self.music=[SBApplication applicationWithProcessIdentifier:music.processIdentifier];
    self.music.delegate=self;self.music.timeout=1200;self.lastID=nil;
    self.artCache=[NSCache new];self.artCache.totalCostLimit=24*1024*1024;self.artCache.countLimit=144;
    NSDictionary *now=[self state];if(!now)return;
    self.music.timeout=300;
    SBElementArray *sources=[self.music elementArrayWithCode:'cSrc'],*playlists=nil;
    for(SBObject *src in sources){
        if(src.kind=='kLib'){playlists=[src elementArrayWithCode:'cUsP'];break;}
    }
    if(!playlists.count)playlists=[self.music elementArrayWithCode:'cUsP'];
    NSMutableArray *rows=[NSMutableArray array];
    self.lists=[NSMutableDictionary dictionary];self.order=[NSMutableDictionary dictionary];
    for(SBObject *pl in playlists){
        NSString *pid=identifier(pl),*name=stringValue(readValue(pl,'pnam'));
        uint32_t kind=pl.specialKind;
        if(!pid.length||!name.length||self.lists[pid]||kind=='kSpF'||kind=='kSpL'||kind=='kSpZ')continue;
        self.lists[pid]=pl;[rows addObject:@{@"id":pid,@"name":name}];
    }
    if(!rows.count){[self warn:@"未读到个人歌单，请检查「音乐」资料库是否已加载。" retry:YES];return;}
    NSNumber *level=[NSUserDefaults.standardUserDefaults objectForKey:@"visualStrength"]?:@75;
    [self emit:@{@"type":@"library",@"level":level,@"onlineLyrics":@([NSUserDefaults.standardUserDefaults boolForKey:@"onlineLyrics"]),@"split":@([NSUserDefaults.standardUserDefaults boolForKey:@"splitLyrics"]),@"now":now,@"rows":rows,@"folder":@([LyricLibrary selected]!=nil)}];
}
- (void)listSongs:(SBObject *)pl pid:(NSString *)pid {
    SBElementArray *tracks=[pl elementArrayWithCode:'cTrk'];
    if(!tracks.count){self.order[pid]=@[];[self emit:@{@"type":@"songs",@"pid":pid,@"songs":@[]}];return;}
    NSArray *ids=[tracks arrayByApplyingSelector:@selector(persistentID)];
    NSArray *names=[tracks arrayByApplyingSelector:@selector(name)];
    NSArray *artists=[tracks arrayByApplyingSelector:@selector(artist)];
    NSArray *times=[tracks arrayByApplyingSelector:@selector(duration)];
    if(!ids||ids.count!=names.count||artists.count!=ids.count||times.count!=ids.count){
        [self warn:@"歌单正在变化，请稍后重新打开。" retry:NO];return;
    }
    self.order[pid]=ids;
    NSMutableArray *items=[NSMutableArray array];
    for(NSUInteger i=0;i<ids.count;i++){
        NSString *tid=stringValue(ids[i]);if(!tid.length)continue;
        [items addObject:@{@"id":tid,@"name":stringValue(names[i]),@"artist":stringValue(artists[i]),@"seconds":seconds(times[i])}];
    }
    [self emit:@{@"type":@"songs",@"pid":pid,@"songs":items}];
    if(self.order.count==1)[self sendState];
}
- (void)changeFolder:(NSURL *)path {
    self.lyricTicket++;
    [self.onlineLyrics cancel];
    BOOL ok=[LyricLibrary choose:path];
    dispatch_async(self.readers,^{ self.lyrics.index=nil; });
    [self emit:@{@"type":@"folder",@"enabled":@([LyricLibrary selected]!=nil),@"error":@(!ok)}];
}
- (void)selectFolder {
    dispatch_async(dispatch_get_main_queue(),^{
        NSOpenPanel *panel=[NSOpenPanel openPanel];
        panel.canChooseFiles=NO;panel.canChooseDirectories=YES;panel.allowsMultipleSelection=NO;
        panel.message=@"选择存放 LRC 的本地文件夹。按歌名和歌手自动匹配，不修改文件。";
        [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result){
            if(result!=NSModalResponseOK||!panel.URL)return;
            NSURL *path=panel.URL;
            dispatch_async(self.worker,^{ [self changeFolder:path]; });
        }];
    });
}
- (void)lookupLyrics:(NSString *)tid serial:(NSNumber *)serial {
    NSString *text=@"",*title=@"",*artist=@"",*album=@"";
    double length=0;
    NSUInteger ticket=++self.lyricTicket;
    [self.onlineLyrics cancel];
    @try{
        SBObject *track=[self.music propertyWithCode:'pTrk'];
        if([identifier(track) isEqual:tid]){
            title=stringValue(readValue(track,'pnam'));artist=stringValue(readValue(track,'pArt'));
            album=stringValue(readValue(track,'pAlb'));length=[seconds(readValue(track,'pDur')) doubleValue];
            NSString *value=stringValue(readValue(track,'pLyr'));
            if(value.length<=262144)text=value;
            if(![identifier(track) isEqual:tid]){text=@"";title=@"";}
        }
    }@catch(NSException *exception){title=@"";text=@"";}
    dispatch_async(self.readers,^{
        @autoreleasepool {
            if(ticket!=self.lyricTicket)return;
            NSMutableDictionary *reply=[@{@"type":@"lyrics",@"tid":tid,@"serial":serial,@"text":text} mutableCopy];
            @try{
                if(title.length&&!timedForDuration(text,length)){
                    NSURL *dir=[LyricLibrary selected];
                    if(dir)[reply addEntriesFromDictionary:[self.lyrics match:dir name:title artist:artist album:album duration:length]];
                    else if([NSUserDefaults.standardUserDefaults dataForKey:lyricKey])reply[@"unavailable"]=@YES;
                }
            }@catch(NSException *exc){reply[@"unavailable"]=@YES;}
            if(ticket!=self.lyricTicket)return;
            if(!timedForDuration(reply[@"text"],length)){
                reply[@"text"]=@"";
                if(title.length&&artist.length&&[NSUserDefaults.standardUserDefaults boolForKey:@"onlineLyrics"]){
                    [self.onlineLyrics lookupTitle:title artist:artist album:album duration:length
                        current:^BOOL{return ticket==self.lyricTicket;}
                        completion:^(NSDictionary *fields){
                            if(ticket!=self.lyricTicket)return;
                            [reply addEntriesFromDictionary:fields];
                            [self emit:reply];
                        }];
                    return;
                }
            }
            [self emit:reply];
        }
    });
}
- (void)openLyrics:(NSString *)tid serial:(NSNumber *)serial {
    dispatch_async(dispatch_get_main_queue(),^{
        NSOpenPanel *panel=[NSOpenPanel openPanel];
        panel.allowedContentTypes=@[[UTType typeWithFilenameExtension:@"lrc"]?:UTTypePlainText];
        panel.allowsMultipleSelection=NO;panel.canChooseDirectories=NO;
        [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result){
            if(result!=NSModalResponseOK)return;
            NSURL *url=panel.URL;
            dispatch_async(self.worker,^{
                NSString *text=nil;
                NSNumber *size=nil,*regular=nil;
                [url getResourceValue:&regular forKey:NSURLIsRegularFileKey error:nil];
                [url getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
                if(regular.boolValue&&size&&size.unsignedLongLongValue<=512*1024){
                    text=[NSString stringWithContentsOfURL:url encoding:NSUTF8StringEncoding error:nil];
                }
                [self emit:@{@"type":@"lyrics",@"tid":tid,@"serial":serial,@"local":@YES,
                    @"text":text?:@"",@"error":@(!text.length)}];
            });
        }];
    });
}
- (void)handle:(NSDictionary *)req {
    NSString *action=stringValue(req[@"action"]);
    if([action isEqual:@"cancelLyrics"]||[action isEqual:@"onlineLyrics"]||[action isEqual:@"connect"]){
        self.lyricTicket++;
        [self.onlineLyrics cancel];
        if([action isEqual:@"cancelLyrics"])return;
        if([action isEqual:@"onlineLyrics"]){
            BOOL on=[req[@"enabled"] isEqual:@YES];
            [NSUserDefaults.standardUserDefaults setBool:on forKey:@"onlineLyrics"];
            [self emit:@{@"type":@"onlineLyrics",@"enabled":@(on)}];
            return;
        }
    }
    if([@[@"connect",@"play",@"toggle",@"next",@"previous",@"seek",@"continuation"] containsObject:action])[self cancelCheck];
    if([@[@"toggle",@"next",@"previous",@"seek"] containsObject:action])self.guardUntil=NSDate.timeIntervalSinceReferenceDate+.75;
    if([action isEqual:@"connect"]||([action isEqual:@"play"]&&![req[@"continuation"] boolValue]&&![req[@"manual"] boolValue])){
        [self.sequence reset];self.requestedPID=nil;self.requestedTID=nil;
    }
    if([action isEqual:@"lyricLayout"]){
        NSNumber *split=req[@"split"];
        if([split isKindOfClass:NSNumber.class])
            [NSUserDefaults.standardUserDefaults setBool:split.boolValue forKey:@"splitLyrics"];
        return;
    }
    if([action isEqual:@"strength"]){
        NSNumber *level=req[@"level"];
        if([level isKindOfClass:NSNumber.class]&&level.integerValue>=0&&level.integerValue<=100)
            [NSUserDefaults.standardUserDefaults setInteger:level.integerValue forKey:@"visualStrength"];
        return;
    }
    if([action isEqual:@"continuation"]){
        self.noContinuation=![req[@"enabled"] boolValue];
        if(!self.noContinuation&&self.music.running)[self sendState];
        return;
    }
    if([action isEqual:@"connect"]){[self.pulse stop];[self connect];return;}
    if([action isEqual:@"pulse"]){
        [self.pulse stop];
        if(![req[@"enabled"] isEqual:@YES])return;
        NSRunningApplication *music=[NSRunningApplication runningApplicationsWithBundleIdentifier:@"com.apple.Music"].firstObject;
        BOOL ok=NO;
        if(music&&self.music.running&&self.music.playerState=='kPSP'){
            self.pulse=[FlowPulse new];
            __weak Flow *owner=self;
            ok=[self.pulse startForMusic:music.processIdentifier onBeat:^(float power){
                [owner emit:@{@"type":@"kick",@"value":@(power)}];
            }];
        }
        [self emit:@{@"type":@"meter",@"enabled":@(ok)}];return;
    }
    if([action isEqual:@"detent"]){
        // Never acknowledge an audible tick from a stale paused-state poll.
        if(!self.music.running||![req[@"stamp"] isKindOfClass:NSNumber.class])return;
        self.failure=0;
        uint32_t state=self.music.playerState;
        if(!self.failure&&(state=='kPSS'||state=='kPSp'))
            [self emit:@{@"type":@"detent",@"stamp":req[@"stamp"]}];
        return;
    }
    if(!self.music.running){[self offline];return;}
    if([action isEqual:@"poll"]){[self sendState];return;}
    self.failure=0;
    NSString *pid=stringValue(req[@"pid"]),*tid=stringValue(req[@"tid"]);
    if([action isEqual:@"cover"]||([action isEqual:@"art"]&&tid.length)){
        [self readImage:pid trackID:tid];return;
    }
    if([action isEqual:@"chooseFolder"]){[self selectFolder];return;}
    if([action isEqual:@"forgetFolder"]){[self changeFolder:nil];return;}
    if([action isEqual:@"lyrics"]||[action isEqual:@"lyricFile"]){
        if(!tid.length||![req[@"serial"] isKindOfClass:NSNumber.class])return;
        if([action isEqual:@"lyricFile"]){[self openLyrics:tid serial:req[@"serial"]];return;}
        [self lookupLyrics:tid serial:req[@"serial"]];
        return;
    }
    if(([action isEqual:@"previous"]||[action isEqual:@"next"])&&tid.length){
        // Play(track) can leave Music with a single-item queue. Resolve a
        // manual step inside the actual playing list, never a browsed one.
        NSString *live=identifier([self.music propertyWithCode:'pTrk']);
        if(live.length&&![live isEqual:tid]){[self sendState];return;}
        SBObject *source=self.lists[pid];
        if(source&&!self.order[pid]&&[identifier(source) isEqual:pid])[self listSongs:source pid:pid];
        if(!source&&[self.order[self.sequence.playlist?:@""] containsObject:tid])pid=self.sequence.playlist;
        NSString *target=[self.sequence manualTarget:tid playlist:pid songs:self.order[pid]
                            previous:[action isEqual:@"previous"] shuffle:self.music.shuffleEnabled];
        if(target.length){
            [self handle:@{@"action":@"play",@"pid":pid,@"tid":target,@"manual":@YES}];return;
        }
        self.failure=0;
    }
    if([action isEqual:@"songs"]||[action isEqual:@"play"]){
        SBObject *pl=self.lists[pid];
        if(!pl||![identifier(pl) isEqual:pid]){[self warn:@"歌单有更改，请刷新后再试。" retry:YES];return;}
        if([action isEqual:@"songs"]){[self listSongs:pl pid:pid];return;}
        NSArray *ids=self.order[pid];NSUInteger n=[ids indexOfObject:tid];
        SBElementArray *tracks=[pl elementArrayWithCode:'cTrk'];
        if(!tid.length||!ids||n>=tracks.count){[self warn:@"未找到这首歌，请重新打开歌单。" retry:NO];return;}
        SBObject *song=[tracks objectAtIndex:n];
        if(![identifier(song) isEqual:tid]){[self warn:@"曲序已更新，请重新打开歌单。" retry:NO];return;}
        // Check again after resolving the playlist. Never jump over Music's own successor.
        if([req[@"continuation"] boolValue]){
            self.failure=0;
            if(self.music.playerState!='kPSS'||self.failure)return;
        }
        self.requestedPID=pid;self.requestedTID=tid;
        [self.music sendEvent:'hook' id:'Play' parameters:keyDirectObject,song,'POne',@NO,0];
    }else if([action isEqual:@"openMusic"]){
        [self.music activate];return;
    }else if([action isEqual:@"shuffle"]&&[req[@"enabled"] isKindOfClass:NSNumber.class]){
        [self.music setShuffleEnabled:[req[@"enabled"] boolValue]];
    }else if([action isEqual:@"repeat"]){
        NSString *mode=stringValue(req[@"mode"]);
        if(![@[@"off",@"one",@"all"] containsObject:mode])return;
        [self.music setSongRepeat:[mode isEqual:@"all"]?'kAll':[mode isEqual:@"one"]?'kRp1':'kRpO'];
    }else if([action isEqual:@"volume"]&&[req[@"value"] isKindOfClass:NSNumber.class]){
        NSInteger v=[req[@"value"] integerValue];
        if(v<0||v>100)return;
        [[self.music propertyWithCode:'pVol'] setTo:@(v)];
    }else if([action isEqual:@"mute"]&&[req[@"enabled"] isKindOfClass:NSNumber.class]){
        [[self.music propertyWithCode:'pMut'] setTo:@([req[@"enabled"] boolValue])];
    }else if([action isEqual:@"toggle"]){
        [self.music sendEvent:'hook' id:'PlPs' parameters:0];
    }else if([action isEqual:@"previous"]){
        [self.music sendEvent:'hook' id:'Prev' parameters:0];
    }else if([action isEqual:@"next"]){
        [self.music sendEvent:'hook' id:'Next' parameters:0];
    }else if([action isEqual:@"seek"]){
        SBObject *song=[self.music propertyWithCode:'pTrk'];
        if(!tid.length||![identifier(song) isEqual:tid]||![req[@"seconds"] isKindOfClass:NSNumber.class])return;
        double length=[seconds(readValue(song,'pDur')) doubleValue];
        if(length>0)[[self.music propertyWithCode:'pPos'] setTo:@(MIN(length,[seconds(req[@"seconds"]) doubleValue]))];
    }else return;
    if(self.failure){[self warn:@"「音乐」没有执行这个操作，请检查歌曲是否可播放。" retry:NO];return;}
    if([action isEqual:@"shuffle"]&&[req[@"ticket"] isKindOfClass:NSNumber.class]){
        NSDictionary *state=[self state];
        if(state)[self emit:@{@"type":@"now",@"now":state,@"orderTicket":req[@"ticket"]}];
    }else [self sendState];
}
- (void)userContentController:(WKUserContentController *)ctrl didReceiveScriptMessage:(WKScriptMessage *)msg {
    if(msg.webView!=self.web||!msg.frameInfo.isMainFrame||![msg.name isEqual:@"flow"]||![msg.body isKindOfClass:NSDictionary.class])return;
    NSDictionary *input=[msg.body copy];
    dispatch_async(self.worker,^{@autoreleasepool{
        @try{[self handle:input];}@catch(NSException *e){[self warn:@"无法同步「音乐」App，请检查是否已打开并授权。" retry:YES];}
    }});
}
@end
int main(int argc,const char *argv[]){
    @autoreleasepool{
        NSApplication *app=NSApplication.sharedApplication;
        Flow *delegate=[Flow new];app.delegate=delegate;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];[app run];
    }
    return 0;
}
