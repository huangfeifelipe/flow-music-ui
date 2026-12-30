#import <Foundation/Foundation.h>

// Only continue an observed song at its natural end. No extrapolation from a
// stale "playing" observation, no repeat at the end unless the user enabled it.
@interface FlowSequence : NSObject
@property(copy) NSString *playlist, *track;
@property(strong) NSMutableSet<NSString *> *heard;
@property(strong) NSMutableArray<NSString *> *history;
@property double end, last;
@property BOOL shuffled;
@end
@implementation FlowSequence
- (void)cancel { self.end=0; self.last=0; }
- (void)reset { [self cancel]; self.playlist=nil; self.track=nil; self.heard=nil;self.history=nil; }
- (void)observe:(NSString *)pid track:(NSString *)tid duration:(double)length
       position:(double)position at:(double)now shuffled:(BOOL)shuffle {
    if(![pid isEqual:self.playlist] || self.shuffled!=shuffle)self.heard=[NSMutableSet set];
    if(![pid isEqual:self.playlist]||self.shuffled!=shuffle)self.history=[NSMutableArray array];
    if(![self.history.lastObject isEqual:tid]){
        [self.history addObject:tid];if(self.history.count>128)[self.history removeObjectAtIndex:0];
    }
    self.shuffled=shuffle; self.playlist=pid; self.track=tid;
    [self.heard addObject:tid];
    double left=length-position;
    self.end=(length>1 && position>0 && left>=-.65 && left<=2.8)?now+MAX(0,left):0;
    self.last=now;
}
- (NSString *)manualTarget:(NSString *)tid playlist:(NSString *)pid songs:(NSArray *)ids
                previous:(BOOL)previous shuffle:(BOOL)shuffle {
    if(!tid.length||!ids.count)return nil;
    NSMutableOrderedSet *valid=[NSMutableOrderedSet orderedSet];
    for(id item in ids)if([item isKindOfClass:NSString.class]&&[item length])[valid addObject:item];
    NSUInteger n=valid.count,i=[valid indexOfObject:tid];
    if(i==NSNotFound||n<2)return nil;
    BOOL known=[pid isEqual:self.playlist]&&self.shuffled;
    if(shuffle&&known&&previous){
        while(self.history.count){
            NSString *prior=self.history.lastObject;
            if([valid containsObject:prior]&&![prior isEqual:tid])return prior;
            [self.history removeLastObject];
        }
    }
    if(!shuffle||previous)return valid[(i+(previous?n-1:1))%n];
    [valid removeObject:tid];
    NSMutableOrderedSet *choices=[valid mutableCopy];
    if(known)[choices minusSet:self.heard];
    if(!choices.count){[self.heard removeAllObjects];choices=valid;}
    return choices[arc4random_uniform((uint32_t)choices.count)];
}
- (NSString *)takeAt:(double)now playlist:(NSString *)pid track:(NSString *)tid
                mode:(uint32_t)mode shuffle:(BOOL)shuffle songs:(NSArray *)ids {
    double deadline=self.end;
    [self cancel];
    if(!deadline || now<deadline-.18 || now>deadline+3 ||
       (pid.length&&![pid isEqual:self.playlist]) || (tid.length&&![tid isEqual:self.track]) || !ids.count)return nil;
    NSUInteger i=[ids indexOfObject:self.track];
    if(i==NSNotFound)return nil;
    if(mode=='kRp1')return self.track;
    NSMutableOrderedSet *valid=[NSMutableOrderedSet orderedSet];
    for(id s in ids)if([s isKindOfClass:NSString.class]&&[s length])[valid addObject:s];
    if(shuffle){
        NSMutableOrderedSet *choices=[valid mutableCopy];
        if(self.shuffled)[choices minusSet:self.heard];
        [choices removeObject:self.track];
        if(!choices.count&&mode=='kAll'){
            [self.heard removeAllObjects]; choices=valid;
            if(choices.count>1)[choices removeObject:self.track];
        }
        return choices.count?choices[arc4random_uniform((uint32_t)choices.count)]:nil;
    }
    NSUInteger n=[valid indexOfObject:self.track];
    if(n==NSNotFound)return nil;
    if(n+1<valid.count)return valid[n+1];
    return mode=='kAll'?valid.firstObject:nil;
}
@end
