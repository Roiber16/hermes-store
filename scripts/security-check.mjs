import {scanAPK} from './security.mjs';
// EICAR is the standard harmless antivirus test string, not executable malware.
const sample=Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
const detected=await scanAPK(sample);
if(detected.status!=='detections')throw Error('ClamAV no superó la prueba EICAR: '+detected.status+' '+detected.reason);
const clean=await scanAPK(Buffer.from('Hermes Store: comprobación del motor de análisis.'));
if(clean.status!=='no_detections')throw Error('ClamAV no superó la prueba de lectura: '+clean.status+' '+clean.reason);
console.log('ClamAV comprobado: lectura correcta y detección de la muestra inofensiva EICAR.');
