import { inflateRawSync } from 'node:zlib';
export function readAPK(bytes) {
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let end=-1;
  for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--)if(v.getUint32(p,true)===0x06054b50&&p+22+v.getUint16(p+20,true)===bytes.length){end=p;break;}
  if(end<0)throw Error('ZIP inválido');
  let p=v.getUint32(end+16,true),manifest;
  for(let i=0;i<v.getUint16(end+10,true);i++){
    if(p+46>end||v.getUint32(p,true)!==0x02014b50)throw Error('ZIP inválido');
    const n=v.getUint16(p+28,true),e=v.getUint16(p+30,true),c=v.getUint16(p+32,true);
    const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+n));
    if(name==='AndroidManifest.xml'){
      const length=v.getUint32(p+20,true),size=v.getUint32(p+24,true),method=v.getUint16(p+10,true),offset=v.getUint32(p+42,true);
      if(size>4*1024*1024||length>4*1024*1024||offset+30>p||v.getUint32(offset,true)!==0x04034b50)throw Error('Manifest demasiado grande');
      const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);
      if(start+length>p)throw Error('ZIP inválido');
      const data=bytes.subarray(start,start+length);
      manifest=method===0?data:method===8?inflateRawSync(data,{maxOutputLength:4*1024*1024}):null;
      if(!manifest||manifest.length!==size)throw Error('Manifest inválido');break;
    }
    p+=46+n+e+c;
  }
  if(!manifest)throw Error('Falta AndroidManifest.xml');
  const b=manifest,d=new DataView(b.buffer,b.byteOffset,b.byteLength),strings=[],result={};
  if(d.getUint16(0,true)!==3||d.getUint32(4,true)>b.length)throw Error('Manifest binario inválido');
  function length8(at){let value=b[at++];if(value&128)value=((value&127)<<8)|b[at++];return [value,at];}
  function length16(at){let value=d.getUint16(at,true);at+=2;if(value&32768){value=((value&32767)*65536)+d.getUint16(at,true);at+=2;}return [value,at];}
  for(let at=d.getUint16(2,true);at+8<=b.length;){
    const type=d.getUint16(at,true),header=d.getUint16(at+2,true),size=d.getUint32(at+4,true);
    if(size<8||at+size>b.length)throw Error('Chunk inválido');
    if(type===1){
      const count=d.getUint32(at+8,true),utf8=!!(d.getUint32(at+16,true)&256),start=at+d.getUint32(at+20,true);
      if(count>100000||at+header+count*4>at+size)throw Error('String pool inválido');
      for(let i=0;i<count;i++){
        let pos=start+d.getUint32(at+header+i*4,true),len;
        if(utf8){[,pos]=length8(pos);[len,pos]=length8(pos);strings.push(new TextDecoder().decode(b.subarray(pos,pos+len)));}
        else{[len,pos]=length16(pos);strings.push(new TextDecoder('utf-16le').decode(b.subarray(pos,pos+len*2)));}
      }
    }else if(type===0x0102){
      const tag=strings[d.getUint32(at+20,true)],start=at+16+d.getUint16(at+24,true),step=d.getUint16(at+26,true),count=d.getUint16(at+28,true);
      if(step<20||start+step*count>at+size)throw Error('Atributos inválidos');
      if(tag==='manifest'||tag==='uses-sdk')for(let i=0;i<count;i++){
        const pos=start+i*step,name=strings[d.getUint32(pos+4,true)],raw=d.getUint32(pos+8,true),kind=b[pos+15],data=d.getUint32(pos+16,true);
        const value=raw!==0xffffffff?strings[raw]:kind===3?strings[data]:kind>=16&&kind<=31?data:null;
        if(['package','versionName','versionCode','minSdkVersion'].includes(name))result[name]=value;
      }
    }
    at+=size;
  }
  if(!result.package||!result.versionName||!Number.isSafeInteger(result.versionCode))throw Error('No se pudo leer la versión del APK');
  const sdk=Number(result.minSdkVersion||1),labels={21:'5',22:'5.1',23:'6',24:'7',25:'7.1',26:'8',27:'8.1',28:'9',29:'10',30:'11',31:'12',32:'12L',33:'13',34:'14',35:'15',36:'16'};
  return {package:result.package,version:result.versionName,versionCode:result.versionCode,android:labels[sdk]?'Android '+labels[sdk]+' o posterior':'Android API '+sdk+' o posterior'};
}
