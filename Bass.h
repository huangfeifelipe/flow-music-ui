#ifndef FLOW_BASS_H
#define FLOW_BASS_H
#include <math.h>
#include <stddef.h>

// Two low-pass stages reject treble. A fast envelope must beat its own
// recent floor to count as an onset. Only scalar state crosses buffers.
typedef struct {
    float a,b,fast,slow,peak;
    float low,attack,release;
    int cooldown,rest;
} FlowBass;

static inline FlowBass flowBass(double rate) {
    return (FlowBass){
        .low=1-exp(-2*M_PI*148/rate),
        .attack=1-exp(-1/(rate*.011)),
        .release=1-exp(-1/(rate*.22)),
        .rest=(int)(rate*.385)
    };
}

static inline float flowOnset(FlowBass *s,const float *samples,size_t length) {
    float hit=0;
    for(size_t i=0;i<length;i++){
        float x=isfinite(samples[i])?samples[i]:0;
        s->a+=s->low*(x-s->a);
        s->b+=s->low*(s->a-s->b);
        s->fast+=s->attack*(fabsf(s->b)-s->fast);
        s->slow+=s->release*(s->fast-s->slow);
        if(s->cooldown>0)s->cooldown--;
        if(!s->cooldown && s->fast>.004f && s->fast>s->slow*1.60f && s->fast>s->peak*1.16f){
            hit=fminf(1,.55f+s->fast*4);
            s->cooldown=s->rest;
        }
        s->peak=fmaxf(s->fast*.76f,s->peak*(1-s->release));
    }
    return hit;
}
#endif
