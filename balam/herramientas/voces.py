# Genera las voces con modelos libres (Piper y Kokoro), las revisa con un transcriptor y las empaqueta.
# Uso: voces.py <carpeta de modelos> <lineas.json> <carpeta de trabajo> genera <i> <n>   |   ... empaca <carpeta voces> <datos/voces.js>
import sys,json,glob,os,hashlib,subprocess,re,unicodedata,difflib,numpy as np,soundfile as sf
V,LI,W,modo=sys.argv[1:5]; V+='/'; os.makedirs(W,exist_ok=True); L=json.load(open(LI))
# personaje: (modelo, voz, velocidad, tono)
D=dict(zip(['cl','al','da','sh'],['es_MX-claude-high','es_MX-ald-medium','es_ES-davefx-medium','es_ES-sharvard-medium']))
VOZ={'Itzel':('k',28,1.04,1),'Lía':('cl',0,1,1),'Nando':('k',29,1.08,1.09),'Bruno':('da',0,.94,.93),'Darío':('sh',0,.98,.88),'Teo':('k',36,1,.97),'':('sh',0,.95,1.09),'Samuel':('sh',0,.95,1.09),
'Voz grabada':('sh',1,.84,.88),'La Relojera':('sh',1,.84,.88),'Rosa':('k',35,.92,.93),'Chepe':('da',0,.92,.84),'Milo':('da',0,1.06,1.17),'Quique':('k',36,.96,1.12),'Abel':('da',0,.88,1.02),'Inés':('sh',1,1,1.06),'Tomás':('k',36,.92,.87),'Nadia':('k',28,.95,.94),'Elías':('k',29,.98,.93)}
nom=lambda q,t:hashlib.md5((q+'|'+t).encode()).hexdigest()[:12]
def limpia(s): s=''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn'); return re.sub(r'[^a-z0-9 ]',' ',s).split()
def parecido(a,b): return difflib.SequenceMatcher(None,''.join(limpia(a)),''.join(limpia(b))).ratio()
def recorta(x,r):
    n=int(r*.01); e=np.array([np.sqrt((x[i:i+n]**2).mean()) for i in range(0,len(x)-n,n)]); k=np.where(e>max(.006,e.max()*.02))[0]
    a=max(0,(k[0]-4)*n); b=min(len(x),(k[-1]+12)*n); x=x[a:b].copy(); f=int(r*.012); x[:f]*=np.linspace(0,1,f); x[-f*4:]*=np.linspace(1,0,f*4); return x
if modo=='genera':
    import sherpa_onnx as so
    i,n=int(sys.argv[5]),int(sys.argv[6]); M={}
    def modelo(c):
        if c in M: return M[c]
        if c=='k': d=glob.glob(V+'kokoro*.d/*')[0]; mc=so.OfflineTtsModelConfig(kokoro=so.OfflineTtsKokoroModelConfig(model=d+'/model.onnx',voices=d+'/voices.bin',tokens=d+'/tokens.txt',data_dir=d+'/espeak-ng-data',lexicon=d+'/lexicon-us-en.txt',lang='es'),num_threads=1)
        else: d=glob.glob(V+'*'+D[c]+'.d/*')[0]; mc=so.OfflineTtsModelConfig(vits=so.OfflineTtsVitsModelConfig(model=glob.glob(d+'/*.onnx')[0],tokens=d+'/tokens.txt',data_dir=d+'/espeak-ng-data'),num_threads=1)
        M[c]=so.OfflineTts(so.OfflineTtsConfig(model=mc)); return M[c]
    a=glob.glob(V+'asr.d/*')[0]; asr=so.OfflineRecognizer.from_whisper(encoder=glob.glob(a+'/*encoder.int8.onnx')[0],decoder=glob.glob(a+'/*decoder.int8.onnx')[0],tokens=glob.glob(a+'/*tokens.txt')[0],language='es',num_threads=1)
    orden=sorted(L,key=lambda x:VOZ[x[0]][0]); 
    for q,t in orden[i::n]:
        o=f'{W}/{nom(q,t)}'
        if os.path.exists(o+'.json'): continue
        c,s,v,p=VOZ[q]; mejor=None
        for k in range(5):
            g=modelo(c).generate(t,sid=s,speed=v*(.84 if len(t)<26 else 1)*[1,.95,.9,1.05,.85][k]); x=recorta(np.array(g.samples,np.float32),g.sample_rate); st=asr.create_stream(); st.accept_waveform(g.sample_rate,np.concatenate([np.zeros(4000,np.float32),x,np.zeros(8000,np.float32)])); asr.decode_stream(st); r=parecido(t,st.result.text)
            if mejor is None or r>mejor[0]+.02: mejor=(r,x,g.sample_rate,st.result.text)
            if r>.95: break
        r,x,f,oido=mejor; sf.write(o+'.wav',x,f); json.dump([q,t,round(r,3),oido,round(len(x)/f,2)],open(o+'.json','w'),ensure_ascii=False)
else:
    sal,idx=sys.argv[5:7]; I={}; packs={}
    for q,t in L:
        o=f'{W}/{nom(q,t)}'; c,s,v,p=VOZ[q]; cinta=q in('Voz grabada',)
        fl='adelay=250,apad=pad_dur=0.6,'+(f'rubberband=pitch={p}:formant=shifted,' if p!=1 else '')+('highpass=f=320,lowpass=f=3100,vibrato=f=5:d=.06,acompressor=ratio=6:threshold=.06,' if cinta else 'highpass=f=75,acompressor=threshold=.12:ratio=2.5:attack=8:release=120,')+'aresample=24000'
        x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',o+'.wav','-af',fl,'-ac','1','-f','f32le','-'],capture_output=True,check=True).stdout,np.float32); x=recorta(x,24000); a=np.abs(x)>.02; x=x*(.115/np.sqrt((x[a]**2).mean())); m=np.abs(x).max(); x=np.tanh(x*1.05)*.95 if m>.9 else x
        mp=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar','24000','-ac','1','-i','-','-c:a','libmp3lame','-b:a','56k','-map_metadata','-1','-f','mp3','-'],input=x.astype(np.float32).tobytes(),capture_output=True,check=True).stdout
        n=re.sub('[^a-z]','',''.join(limpia(q))) or 'samuel'; b=packs.setdefault(n,bytearray()); I[q+'|'+t]=[n,len(b),len(mp),round(len(x)/24000,2)]; b+=mp
    for n,b in packs.items(): open(f'{sal}/{n}.mp3','wb').write(b)
    open(idx,'w').write('// Generado por herramientas/voces.py: frase -> [archivo, byte inicial, bytes, segundos]\nexport default '+json.dumps(I,ensure_ascii=False,separators=(',',':'))+';\n'); print(len(I),'frases',round(sum(len(b) for b in packs.values())/1e6,2),'MB',round(sum(v[3] for v in I.values())),'s')
