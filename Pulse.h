#import <Foundation/Foundation.h>

// Ephemeral intensity only. The signal never leaves the audio callback.
@interface FlowPulse : NSObject
- (BOOL)startForMusic:(pid_t)pid onBeat:(void (^)(float))onBeat;
- (void)stop;
@end
