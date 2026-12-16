/* NutriStudio Mobile 0.1 TEST — encrypted snapshot format v1. */
const NSMobileCrypto = (() => {
  'use strict';
  const MAGIC='NutriStudioMobile-TEST', ITER=600000, MAX=2*1024*1024;
  const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
  const bytesTo64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
  const from64=(s,max)=>{if(typeof s!=='string'||s.length>Math.ceil(max/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('Formato archivio non valido.');const result=Uint8Array.from(atob(s),x=>x.charCodeAt(0));if(result.length>max)throw Error('Archivio troppo grande.');return result};
  function supported(){return Boolean(globalThis.isSecureContext && globalThis.crypto?.subtle)}
  function ensure(){if(!supported())throw Error('Apri l’app mediante HTTPS oppure localhost.')}
  function passCheck(password){if(typeof password!=='string'||password.length<12||password.length>256)throw Error('Usa una password di almeno 12 caratteri, massimo 256.')}
  async function key(password,salt,usage){
    const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITER},material,{name:'AES-GCM',length:256},false,[usage]);
  }
  function aad(){return encoder.encode(MAGIC+'|1|PBKDF2-SHA256|'+ITER+'|AES-256-GCM')}
  function envelope(raw){
    let x;try{x=JSON.parse(raw)}catch{throw Error('File non valido.')}
    if(!x||x.format!==MAGIC||x.version!==1||x.kdf!=='PBKDF2-SHA256'||x.iterations!==ITER||x.cipher!=='AES-256-GCM')throw Error('Seleziona un archivio cifrato Mobile TEST compatibile.');
    if(Object.keys(x).sort().join(',')!=='cipher,data,format,iterations,iv,kdf,salt,version')throw Error('Formato archivio non valido.');
    const salt=from64(x.salt,16),iv=from64(x.iv,12),data=from64(x.data,MAX+16);
    if(salt.length!==16||iv.length!==12||data.length<17)throw Error('Archivio incompleto.');
    return {salt,iv,data};
  }
  async function encrypt(value,password){
    ensure();passCheck(password);
    const plain=encoder.encode(JSON.stringify(value));if(plain.length>MAX)throw Error('Archivio troppo grande. Riduci il numero dei pazienti selezionati.');
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    try{const k=await key(password,salt,'encrypt');const data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(),tagLength:128},k,plain));
      return JSON.stringify({format:MAGIC,version:1,kdf:'PBKDF2-SHA256',iterations:ITER,cipher:'AES-256-GCM',salt:bytesTo64(salt),iv:bytesTo64(iv),data:bytesTo64(data)});
    }finally{plain.fill(0)}
  }
  async function decrypt(raw,password){
    ensure();passCheck(password);
    if(typeof raw!=='string'||raw.length>3*1024*1024)throw Error('Archivio troppo grande.');
    const {salt,iv,data}=envelope(raw);
    const k=await key(password,salt,'decrypt');
    let plain;
    try{plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(),tagLength:128},k,data));return JSON.parse(decoder.decode(plain))}
    catch{throw Error('Password errata o archivio danneggiato.')}
    finally{if(plain)plain.fill(0)}
  }
  return {encrypt,decrypt,supported,envelope};
})();
