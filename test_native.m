#import <Foundation/Foundation.h>
#import "Sequence.h"
#import "LyricLibrary.h"
#import <assert.h>

static void listTest(void) {
    FlowSequence *q=[FlowSequence new];
    NSArray *ids=@[@"a",@"b",@"c"];
    void (^observe)(NSString *,double,BOOL)=^(NSString *t,double pos,BOOL shuffle){
        [q observe:@"list" track:t duration:100 position:pos at:1000 shuffled:shuffle];
    };
    NSString *(^next)(uint32_t,BOOL)=^NSString *(uint32_t repeat,BOOL shuffle){
        return [q takeAt:1001 playlist:@"" track:@"" mode:repeat shuffle:shuffle songs:ids];
    };
    observe(@"a",99,NO);assert([next('kRpO',NO) isEqual:@"b"]);assert(!next('kRpO',NO));
    observe(@"b",99,NO);assert([next('kRpO',NO) isEqual:@"c"]);
    observe(@"c",99,NO);assert(!next('kRpO',NO));
    observe(@"c",99,NO);assert([next('kAll',NO) isEqual:@"a"]);
    observe(@"a",99,NO);assert([next('kRp1',NO) isEqual:@"a"]);
    puts("PASS • native natural end, one-shot, end of list, repeat all and repeat one");
    observe(@"a",99,NO);[q cancel];assert(!next('kRpO',NO));
    observe(@"a",99,NO);assert(![q takeAt:1001 playlist:@"other" track:@"" mode:'kAll' shuffle:NO songs:ids]);
    observe(@"a",99,NO);assert(![q takeAt:1001 playlist:@"list" track:@"b" mode:'kAll' shuffle:NO songs:ids]);
    observe(@"a",99,NO);assert(![q takeAt:1010 playlist:@"" track:@"" mode:'kAll' shuffle:NO songs:ids]);
    observe(@"a",98,NO);assert(!next('kAll',NO));
    observe(@"a",40,NO);assert(!next('kAll',NO));
    puts("PASS • canceled, playlist change, native advance, stale timer, early stop and partial play");
    observe(@"a",99,YES);observe(@"b",99,YES);assert([next('kRpO',YES) isEqual:@"c"]);
    observe(@"c",99,YES);assert(!next('kRpO',YES));
    observe(@"c",99,YES);NSString *target=next('kAll',YES);assert(target&&![target isEqual:@"c"]);
    puts("PASS • shuffle exhausts the bag before repeating");
    assert([[q manualTarget:@"c" playlist:@"list" songs:ids previous:YES shuffle:YES] isEqual:@"b"]);
    assert([[q manualTarget:@"c" playlist:@"list" songs:ids previous:NO shuffle:NO] isEqual:@"a"]);
    assert([[q manualTarget:@"a" playlist:@"list" songs:ids previous:YES shuffle:NO] isEqual:@"c"]);
    assert(![q manualTarget:@"absent" playlist:@"list" songs:ids previous:NO shuffle:NO]);
    assert(![q manualTarget:@"a" playlist:@"list" songs:@[@"a"] previous:NO shuffle:NO]);
    assert(([[q manualTarget:@"a" playlist:@"list" songs:@[@"a",NSNull.null,@"b"] previous:NO shuffle:YES] isEqual:@"b"]));
    puts("PASS • direct manual steps, wrap, shuffle history, missing IDs and single-song queue");
}
static void folderTest(void){
    NSURL *dir=[NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:NSUUID.UUID.UUIDString] isDirectory:YES];
    NSFileManager *fm=NSFileManager.defaultManager;
    assert([fm createDirectoryAtURL:dir withIntermediateDirectories:YES attributes:nil error:nil]);
    @try{
        LyricLibrary *library=[LyricLibrary new];
        void (^add)(NSString*,NSString*)=^(NSString *file,NSString *body){
            assert([body writeToURL:[dir URLByAppendingPathComponent:file] atomically:YES encoding:NSUTF8StringEncoding error:nil]);
        };
        NSDictionary *(^match)(void)=^NSDictionary *{
            return [library match:dir name:@"测试" artist:@"Example A" album:@"Studio" duration:143];
        };
        add(@"测试 - Example A.lrc",@"[00:02]Cue 1\n[01:40]Last");
        assert([match()[@"text"] containsString:@"Cue 1"]);
        add(@"other.lrc",@"[ti:測試]\n[ar:EXAMPLE A]\n[al:Studio]\n[length:02:23]\n[00:10.00]Cue 2\n[01:40]Last");
        assert([match()[@"text"] containsString:@"Cue 2"]);
        add(@"third.lrc",@"[ti:測試]\n[ar:Example A]\n[al:Studio]\n[length:02:24]\n[00:00]Cue 3\n[01:40]Last");
        assert([match()[@"ambiguous"] boolValue]);
        puts("PASS • automatic filename, traditional/simplified, tag, duration, album and duplicate matching");
        for(NSString *f in @[@"测试 - Example A.lrc",@"other.lrc",@"third.lrc"])
            assert([fm removeItemAtURL:[dir URLByAppendingPathComponent:f] error:nil]);
        add(@"Example A - 测试 (Live).lrc",@"[01:01]Cue 4\n[01:40]Last");
        add(@"测试.lrc",@"[ti:测试]\n[ar:Example B]\n[00:00]Cue 5\n[01:40]Last");
        add(@"plain.lrc",@"[ti:测试]\n[ar:Example A]\nno time");
        add(@"tag.lrc",@"[ti:测试]\n[ar:Example A]\n[length:03:30]\n[00:00]Cue 6\n[01:40]Last");
        add(@"Example A - 测试.lrc",@"[ti:测试]\n[ar:Example A]\n[al:Other]\n[01:00]Cue 7\n[01:40]Last");
        assert(!match()[@"text"]);
        puts("PASS • reject different artist, live version, plain text, wrong album and wrong duration");
        add(@"manual.txt",@"[00:00]test");
        NSURL *link=[dir URLByAppendingPathComponent:@"测试 - Example A.lrc"];
        assert([fm createSymbolicLinkAtURL:link withDestinationURL:[dir URLByAppendingPathComponent:@"manual.txt"] error:nil]);
        assert(!match()[@"text"]);
        assert(![library match:nil name:@"a" artist:@"b" album:@"" duration:1].count);
        puts("PASS • no symlink and no unselected folder read");
    }@finally{[fm removeItemAtURL:dir error:nil];}
}
int main(void){@autoreleasepool{listTest();folderTest();}return 0;}
