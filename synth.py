import json
import numpy as np
from pathlib import Path
from piper_tts import PiperVoice, SynthesisConfig
import lameenc
out=Path('assets/voices')
out.mkdir(exist_ok=True,parents=True)
q,cues=json.loads(Path('lines.json').read_text(encoding='utf8'))
assert len(set(q))==300
def build(name):
    voice=PiperVoice.load('ru_RU-'+name+'-medium.onnx')
    cfg=SynthesisConfig(length_scale=.958 if name=='dmitri' else 1.,noise_scale=.45,noise_w_scale=.27,sentence_silence=.16)
    index={}
    def pack(k,entries):
        pad=np.zeros(4410,dtype=np.int16)
        blocks=[pad]
        pos=len(pad)
        for key,text in entries.items():
            text=text.replace('66,5°','шестидесяти шести с половиной градусов').replace('в 1956 году','в тысяча девятьсот пятьдесят шестом году').replace('1914 года','тысяча девятьсот четырнадцатого года')
            samples=np.concatenate([c.audio_int16_array for c in voice.synthesize(text,cfg)])
            good=np.nonzero(np.abs(samples.astype(np.int32))>300)[0]
            assert len(good)>500,(name,key)
            s=samples[max(0,good[0]-1543):good[-1]+1984].astype(float)
            s=np.int16(s*28900/np.max(np.abs(s)))
            index[key]=[k,round((pos-900)/22050,6),round((len(s)+3100)/22050,6)]
            blocks.extend([s,pad])
            pos+=len(s)+len(pad)
        enc=lameenc.Encoder()
        enc.set_bit_rate(80)
        enc.set_in_sample_rate(22050)
        enc.set_channels(1)
        enc.set_quality(2)
        audio=bytes(enc.encode(np.concatenate(blocks).astype('<i2').tobytes())+enc.flush())
        (out/(name+'-'+k+'.mp3')).write_bytes(audio)
        print(name,k,len(audio),flush=True)
    pack('demo',{'preview':cues['preview']})
    pack('guide',{k:v for k,v in cues.items() if k!='preview'})
    for i in range(0,len(q),10):
        pack(str(i//10),{'q'+str(j):q[j] for j in range(i,min(i+10,len(q)))})
    return index
bank={n:build(n) for n in ['dmitri','denis']}
(out/'clips.json').write_text(json.dumps({'questions':q,'bank':bank},ensure_ascii=False,separators=(',',':')),encoding='utf8')
