#import <Foundation/Foundation.h>
#import "LyricLibrary.h"
#import <assert.h>

static void timingTest(void){
    assert(!timed(nil));
    assert(!timed(@"plain text\n[00:01]"));
    assert(!timed(@"[00:01.2]A\n[00:01:200]B"));
    assert(!timed(@"[00:01]A\n[00:70]B\n[00:04] \n[ar:X]"));
    assert(!timed(@"[offset:+3000]\n[00:01]A\n[00:02]B"));
    assert(timed(@"\uFEFF[00:00.1][00:01:20]A\r\n"));
    assert(timed(@"[00:01]A\r[00:02]B"));
    assert(!timedForDuration(@"[00:07]A\n[03:30]B",210));
    assert(timedForDuration(@"[00:07]A\n[03:29.999]B",210));
    assert(timedForDuration(@"[offset:500]\n[03:30]B\n[00:01]A",210));
    assert(!timedForDuration(@"[offset:-500]\n[03:29.50]B\n[00:01]A",210));
    assert(timedForDuration(@"[03:30]B\n[00:02]A\n[00:01]C",210));
    puts("PASS • distinct real cues, fractions, translations, offsets, repeated tags, duration and unordered cues");
}

static void matchingTest(void){
    NSFileManager *fm=NSFileManager.defaultManager;
    NSURL *dir=[fm.temporaryDirectory URLByAppendingPathComponent:NSUUID.UUID.UUIDString isDirectory:YES];
    assert([fm createDirectoryAtURL:dir withIntermediateDirectories:NO attributes:nil error:nil]);
    @try {
        LyricLibrary *library=[LyricLibrary new];
        NSURL *sample=[dir URLByAppendingPathComponent:@"sample.lrc"];
        NSString *cues=@"\n[00:01.5]Cue A\n[03:10.01]Cue B";
        void (^write)(NSString *)=^(NSString *meta){
            assert([[meta stringByAppendingString:cues] writeToURL:sample atomically:YES encoding:NSUTF8StringEncoding error:nil]);
            library.index=nil;
        };
        NSDictionary *(^match)(NSString *,NSString *,NSString *,double)=^NSDictionary *(NSString *name,NSString *singer,NSString *release,double duration){
            return [library match:dir name:name artist:singer album:release duration:duration];
        };
        NSString *title=@"Café (feat. Bravo)";
        write(@"[ti:Café]\n[ar:Alpha/Bravo]\n[al:Start]\n[length:03:22]");
        assert(match(title,@"ALPHA",@"Start - Single",204)[@"text"]);
        assert(match(@"Café",@"Alpha & Bravo",@"Start",202)[@"text"]);
        assert(match(@"Café (ft. Bravo)",@"Alpha",@"Start",202)[@"text"]);
        assert(!match(@"Café",@"Alpha",@"Start",202)[@"text"]);
        assert(!match(@"Café (feat. Charlie)",@"Alpha",@"Start",202)[@"text"]);
        assert(!match(@"Café (Live) (feat. Bravo)",@"Alpha",@"Start",202)[@"text"]);
        assert(!match(@"Café (Remix) (feat. Bravo)",@"Alpha",@"Start",202)[@"text"]);
        assert(!match(title,@"Alpha",@"Start (Live)",202)[@"text"]);
        assert(!match(title,@"Alpha",@"Start",206)[@"text"]);
        write(@"[ti:Café]\n[ar:Alpha/Bravo]");
        assert(!match(title,@"Alpha",@"Start",202)[@"text"]);
        write(@"[ti:Café]\n[ar:Alpha/Bravo]\n[length:03:22]");
        assert(match(title,@"Alpha",@"",202)[@"text"]);
        write(@"[ti:Café (feat. Bravo)]\n[ar:Alpha]\n[al:Start]");
        assert(match(@"Café",@"Alpha、Bravo",@"Start",202)[@"text"]);
        assert(!match(title,@"Alpha",@"Start",185)[@"text"]);
        assert(match(title,@"Alpha",@"Start",202)[@"text"]);
        assert(![library.index.description containsString:@"Cue A"]);
        puts("PASS • complete guest credits, release suffixes, version protection, duration-aware cached matches");
        write(@"[ti:Café]\n[ar:Alpha]\n[ar:Bravo]\n[al:Start]");
        assert(!match(@"Café",@"Bravo",@"Start",202)[@"text"]);
        write(@"[ti:Café]\n[ar:Alpha]\n[length:02:82]");
        assert(!match(@"Café",@"Alpha",@"Start",202)[@"text"]);
        write(@"[ti:Café]\n[ar:Alpha]\n[al:Start]\n[length:03:22]");
        NSURL *bad=[dir URLByAppendingPathComponent:@"bad.lrc"];
        assert([@"[ti:Café]\n[ar:Alpha]\n[al:Start]\n[length:03:22]\n[00:01]A\n[04:00]B" writeToURL:bad atomically:YES encoding:NSUTF8StringEncoding error:nil]);
        assert([match(@"Café",@"Alpha",@"Start",202)[@"text"] hasSuffix:@"Cue B"]);
        assert([fm removeItemAtURL:sample error:nil]);
        assert(!match(@"Café",@"Alpha",@"Start",202)[@"text"]);
        puts("PASS • invalid tags, unreachable cues, safe fallback and removal");
    } @finally {
        [fm removeItemAtURL:dir error:nil];
    }
}

int main(void){@autoreleasepool{timingTest();matchingTest();}return 0;}
