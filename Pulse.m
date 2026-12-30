#import "Pulse.h"
#import "Bass.h"
#import <CoreAudio/CoreAudio.h>
#import <CoreAudio/CATapDescription.h>
#import <CoreAudio/AudioHardwareTapping.h>
#import <stdatomic.h>

static OSStatus readAudioValue(AudioObjectID object,AudioObjectPropertySelector selector,
        UInt32 qualifierSize,const void *qualifier,UInt32 bytes,void *out){
    AudioObjectPropertyAddress address={selector,kAudioObjectPropertyScopeGlobal,kAudioObjectPropertyElementMain};
    return AudioObjectGetPropertyData(object,&address,qualifierSize,qualifier,&bytes,out);
}

@implementation FlowPulse {
    AudioObjectID _tap,_device;
    AudioDeviceIOProcID _reader;
    dispatch_source_t _meter;
}
- (void)stop {
    if(_meter){dispatch_source_cancel(_meter);_meter=nil;}
    if(_reader){
        AudioDeviceStop(_device,_reader);
        AudioDeviceDestroyIOProcID(_device,_reader);
        _reader=NULL;
    }
    if(_device){AudioHardwareDestroyAggregateDevice(_device);_device=0;}
    if(@available(macOS 14.2,*)){
        if(_tap){AudioHardwareDestroyProcessTap(_tap);_tap=0;}
    }
}
- (BOOL)startForMusic:(pid_t)pid onBeat:(void (^)(float))onBeat {
    [self stop];
    if(pid<=0)return NO;
    if(@available(macOS 14.2,*)){
        BOOL started=NO;
        @try{
            AudioObjectID object=0;
            // Core Audio's process-ID to object-ID selector from AudioHardware.h.
            if(readAudioValue(kAudioObjectSystemObject,'id2p',
                sizeof(pid),&pid,sizeof(object),&object)||!object)return NO;
            CATapDescription *desc=[[CATapDescription alloc]initMonoMixdownOfProcesses:@[@(object)]];
            desc.name=@"Flow Music Pulse";desc.privateTap=YES;desc.muteBehavior=CATapUnmuted;
            if(AudioHardwareCreateProcessTap(desc,&_tap)||!_tap)return NO;
            AudioStreamBasicDescription fmt={0};
            if(readAudioValue(_tap,kAudioTapPropertyFormat,0,NULL,sizeof(fmt),&fmt)||
                fmt.mFormatID!=kAudioFormatLinearPCM||!(fmt.mFormatFlags&kAudioFormatFlagIsFloat)||
                fmt.mBitsPerChannel!=32||fmt.mChannelsPerFrame!=1||!(fmt.mSampleRate>=8000&&fmt.mSampleRate<=384000))return NO;
            NSDictionary *options=@{
                @kAudioAggregateDeviceNameKey:@"Flow Music Pulse",
                @kAudioAggregateDeviceUIDKey:NSUUID.UUID.UUIDString,
                @"private":@YES, // Private to this process.
                @kAudioAggregateDeviceTapAutoStartKey:@YES,
                @kAudioAggregateDeviceTapListKey:@[@{@kAudioSubTapUIDKey:desc.UUID.UUIDString}]
            };
            if(AudioHardwareCreateAggregateDevice((__bridge CFDictionaryRef)options,&_device)||!_device)return NO;
            __block FlowBass detector=flowBass(fmt.mSampleRate);
            __block atomic_uint power;
            atomic_init(&power,0);
            if(AudioDeviceCreateIOProcIDWithBlock(&_reader,_device,NULL,
              ^(const AudioTimeStamp *now,const AudioBufferList *input,const AudioTimeStamp *when,
                AudioBufferList *output,const AudioTimeStamp *outTime){
                if(!input||input->mNumberBuffers!=1)return;
                const AudioBuffer b=input->mBuffers[0];
                if(!b.mData||b.mNumberChannels!=1)return;
                float hit=flowOnset(&detector,b.mData,b.mDataByteSize/sizeof(float));
                if(hit>0)atomic_store(&power,(unsigned)(hit*100));
              }))return NO;
            if(AudioDeviceStart(_device,_reader))return NO;
            _meter=dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER,0,0,dispatch_get_main_queue());
            dispatch_source_set_timer(_meter,DISPATCH_TIME_NOW,16*NSEC_PER_MSEC,3*NSEC_PER_MSEC);
            dispatch_source_set_event_handler(_meter,^{
                unsigned level=atomic_exchange(&power,0);
                if(level)onBeat(level/100.f);
            });
            dispatch_resume(_meter);started=YES;
        }@finally{if(!started)[self stop];}
        return started;
    }
    return NO;
}
- (void)dealloc {[self stop];}
@end
