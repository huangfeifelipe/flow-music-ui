#include "Bass.h"
#include <assert.h>
#include <stdio.h>

int main(void){
    FlowBass b=flowBass(48000);
    float block[480]={0};
    for(int i=0;i<160;i++)assert(flowOnset(&b,block,480)==0);
    int hits=0;
    for(int k=0;k<400;k++){
        for(int j=0;j<480;j++){
            int sample=(k%50)*480+j;
            block[j]=sample<4800?.36*sin(sample*2*M_PI*65/48000):0;
        }
        hits+=flowOnset(&b,block,480)>0;
    }
    assert(hits==8);
    b=flowBass(48000);
    for(int k=0;k<100;k++){
        for(int j=0;j<480;j++)block[j]=.14*sin(j*2*M_PI*6000/48000);
        assert(!flowOnset(&b,block,480));
    }
    puts("PASS • low-frequency transients, silence and high-frequency rejection");
}
