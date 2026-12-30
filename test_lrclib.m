#import "FlowLRCLIB.h"
#import <assert.h>
@interface StubLookup : FlowLRCLIB
@property NSUInteger requests;
@property(strong) NSDictionary *record;
@end
@implementation StubLookup
- (void)fetch:(NSURL *)url reply:(FlowJSONReply)reply {
    assert([url.host isEqual:@"lrclib.net"]);
    self.requests++;
    if([url.path isEqual:@"/api/v2/search"]){
        assert([url.query isEqual:@"track_name=Demo&artist_name=Artist"]);
        reply(@[self.record],nil);
    }else{
        assert([url.path isEqual:@"/api/get/1"]&&!url.query);
        reply(self.record,nil);
    }
}
@end
int main(void){@autoreleasepool{
    NSURL *url=flowSearchURL(@"雨 + 天?#",@"A&B");
    NSURLComponents *p=[NSURLComponents componentsWithURL:url resolvingAgainstBaseURL:NO];
    assert([p.scheme isEqual:@"https"]&&[p.host isEqual:@"lrclib.net"]&&p.queryItems.count==2);
    assert([p.queryItems.firstObject.value isEqual:@"雨 + 天?#"]&&[p.queryItems.lastObject.value isEqual:@"A&B"]);
    assert([p.percentEncodedQuery containsString:@"%2B"]);
    assert(!flowSearchURL(@"https://example.invalid/",@"Demo")&&!flowSearchURL(@"/music/sample",@"Demo"));
    assert(!flowSearchURL(@"",@"Demo")&&!flowSearchURL(@"Demo",@"A\nB"));
    assert([otherScriptURL(@"说话",@"星云") isEqual:flowSearchURL(@"說話",@"星雲")]);
    assert([otherScriptURL(@"說話",@"星雲") isEqual:flowSearchURL(@"说话",@"星云")]);
    assert(!otherScriptURL(@"Demo",@"Artist"));
    puts("PASS • only song and artist in the URL, encoded Unicode, safe punctuation, block paths and URLs");
    NSString *timing=@"[00:01]A\n[01:30]B";
    NSDictionary *row=@{@"id":@1,@"trackName":@"Demo",@"artistName":@"Artist",@"albumName":@"Studio",
        @"duration":@200,@"instrumental":@NO,@"hasSyncedLyrics":@YES,@"syncedLyrics":timing};
    NSDictionary *(^pick)(NSArray *)=^NSDictionary *(NSArray *values){return flowPick(values,@"Demo",@"Artist",@"Studio - Single",201);};
    assert([pick(@[row])[@"id"] isEqual:@1]);
    NSMutableDictionary *other=[row mutableCopy];other[@"id"]=@2;
    assert([pick(@[row,other])[@"online"] isEqual:@"ambiguous"]);
    other[@"albumName"]=@"Studio - Single";
    assert([pick(@[row,other])[@"id"] isEqual:@2]);
    other[@"albumName"]=@"Studio";
    for(NSDictionary *patch in @[@{@"trackName":@"Demo (Live)"},@{@"artistName":@"Cover"},@{@"albumName":@"Remix"},
        @{@"duration":@205},@{@"instrumental":@YES},@{@"hasSyncedLyrics":@NO},@{@"id":@"bad"},@{@"id":@YES}]){
        NSMutableDictionary *bad=[row mutableCopy];[bad addEntriesFromDictionary:patch];
        assert(!pick(@[bad])[@"id"]);
    }
    assert(!pick(@[NSNull.null])[@"id"]);
    assert([flowValidate(row,@1,@"Demo",@"Artist",@"Studio",201)[@"text"] isEqual:timing]);
    assert(!flowValidate(row,@2,@"Demo",@"Artist",@"Studio",201)[@"text"]);
    for(id bad in @[@"abc",@"[00:01]A\n[00:01]B",@"[00:00]A\n[10:00]B",NSNull.null]){
        other[@"syncedLyrics"]=bad;
        assert(!flowValidate(other,@2,@"Demo",@"Artist",@"Studio",201)[@"text"]);
    }
    puts("PASS • exact match, conflicts, duplicate editions, covers, instrumentals, timestamps and ID validation");
    dispatch_queue_t queue=dispatch_queue_create("flow.test",DISPATCH_QUEUE_SERIAL);
    StubLookup *stub=[[StubLookup alloc] initWithQueue:queue];stub.record=row;
    dispatch_semaphore_t signal=dispatch_semaphore_create(0);
    dispatch_sync(queue,^{
        [stub lookupTitle:@"Demo" artist:@"Artist" album:@"Studio" duration:200 current:^BOOL{return YES;}
          completion:^(NSDictionary *r){assert(0);}];
    });
    [stub cancel];
    dispatch_async(queue,^{
        [stub lookupTitle:@"Demo" artist:@"Artist" album:@"Studio" duration:200 current:^BOOL{return YES;}
          completion:^(NSDictionary *r){
              assert([r[@"text"] isEqual:timing]&&[r[@"online"] isEqual:@"match"]&&stub.requests==2);
              dispatch_semaphore_signal(signal);
          }];
    });
    assert(!dispatch_semaphore_wait(signal,dispatch_time(DISPATCH_TIME_NOW,3*NSEC_PER_SEC)));
    [stub.session invalidateAndCancel];
    puts("PASS • rapid track changes cancel stale work, one search and one text lookup");
}return 0;}
