import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

export const pendingScan = {status:'pending', engine:'ClamAV', reason:'Este archivo todavía no tiene un análisis disponible.'};
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const runCommand = (command, args) => new Promise(resolve => {
  execFile(command, args, {encoding:'utf8', timeout:360000, maxBuffer:2 * 1024 * 1024, env:{...process.env, LC_ALL:'C', TZ:'UTC'}}, (error, stdout, stderr) => resolve({code:error ? (Number.isInteger(error.code) ? error.code : null) : 0, stdout:stdout || '', stderr:stderr || '', failed:!!error && !Number.isInteger(error.code)}));
});

export function parseEngine(value, now = new Date()) {
  const match = String(value).trim().match(/^ClamAV ([\d.]+)\/(\d+)\/(.+)$/);
  if (!match) throw Error('No se pudo comprobar la versión de ClamAV y de sus firmas.');
  const timestamp = Date.parse(match[3] + (/\b(?:GMT|UTC)\b|[+-]\d{4}/.test(match[3]) ? '' : ' UTC'));
  if (!Number.isFinite(timestamp) || timestamp > now.getTime() + 3600000 || now.getTime() - timestamp > 72 * 3600000) throw Error('Las firmas de ClamAV no están actualizadas.');
  return {engineVersion:match[1], signatureVersion:match[2], signatureDate:new Date(timestamp).toISOString()};
}

export function classifyScan(result, filePath) {
  const output = String(result.stdout || '') + '\n' + String(result.stderr || '');
  const detections = [...output.matchAll(/: ([^\r\n]+) FOUND\s*$/gm)].map(m => m[1]);
  if (result.failed || ![0, 1].includes(result.code) || /(?:ERROR|WARNING|limits?[ ._-]*exceeded|encrypted|skipped)/i.test(output)) return {status:'error', detections, reason:'El análisis no se completó. La descarga queda pendiente de revisión.'};
  if (result.code === 1 && detections.length) return {status:'detections', detections, reason:'ClamAV ha emitido una alerta. La descarga queda pendiente de revisión.'};
  if (result.code !== 0 || detections.length || !output.includes(filePath + ': OK') || !/^Scanned files:\s*[1-9]\d*\s*$/m.test(output) || !/^Infected files:\s*0\s*$/m.test(output)) return {status:'error', detections, reason:'No se pudo confirmar que el archivo se haya analizado por completo.'};
  return {status:'no_detections', detections:[], reason:'ClamAV no detectó amenazas en este análisis.'};
}

// The APK is read as data. It is never installed or executed.
export async function scanAPK(bytes, {run = runCommand, now = new Date()} = {}) {
  const report = {schemaVersion:1, engine:'ClamAV', sha256:createHash('sha256').update(bytes).digest('hex'), size:bytes.length, scannedAt:now.toISOString(), status:'error', detections:[]};
  let folder;
  try {
    const version = await run('clamscan', ['--version']);
    if (version.code !== 0 || version.failed) throw Error('ClamAV no está disponible.');
    Object.assign(report, parseEngine(version.stdout, now));
    folder = await mkdtemp(path.join(tmpdir(), 'hermes-scan-'));
    const filePath = path.join(folder, 'application.apk');
    await writeFile(filePath, bytes, {mode:0o600});
    const result = await run('clamscan', ['--stdout','--bytecode-timeout=60000','--official-db-only=yes','--scan-archive=yes','--alert-exceeds-max=yes','--alert-encrypted=yes','--max-filesize=160M','--max-scansize=512M','--max-recursion=32','--max-files=10000','--max-scantime=240000','--allmatch=yes','--',filePath]);
    Object.assign(report, classifyScan(result, filePath));
    report.log = (String(result.stdout || '') + '\n' + String(result.stderr || '')).split(filePath).join('APK').slice(0, 20000);
  } catch (error) {
    report.reason = error.message;
  } finally {
    if (folder) await rm(folder, {recursive:true, force:true});
  }
  return report;
}

export function acceptScan(report, {sha256, size}) {
  if (!report || report.engine !== 'ClamAV' || report.sha256 !== sha256 || report.size !== size || !['no_detections','detections','error'].includes(report.status) || !Number.isFinite(Date.parse(report.scannedAt))) throw Error('El informe no corresponde al APK descargable.');
  if (report.status === 'no_detections' && (!report.engineVersion || !report.signatureVersion || !report.signatureDate || !Array.isArray(report.detections) || report.detections.length)) throw Error('El informe de ClamAV está incompleto.');
  return {...report, reportURL:'reports/' + sha256 + '.html', reportJSON:'reports/' + sha256 + '.json'};
}

export function securityReportHTML(report) {
  const label = {no_detections:'Sin detecciones en este análisis', detections:'Alerta pendiente de revisión', error:'Análisis incompleto'}[report.status] || 'Análisis pendiente';
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Informe del APK · Hermes Store</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#172338;max-width:850px;margin:auto;padding:24px}a{color:#315dde}h1{font-size:28px}dt{font-weight:700;margin-top:14px}dd{margin:0}code{overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f5fb;padding:18px;border-radius:12px}</style><a href="../index.html">Hermes Store</a><h1>${escape(label)}</h1><p>${escape(report.reason)}</p><dl><dt>Motor</dt><dd>ClamAV ${escape(report.engineVersion || 'no disponible')}</dd><dt>Fecha del análisis</dt><dd>${escape(report.scannedAt)}</dd><dt>Firmas</dt><dd>${escape(report.signatureVersion || 'no disponible')} · ${escape(report.signatureDate || '')}</dd><dt>Tamaño</dt><dd>${escape(report.size)} bytes</dd><dt>SHA-256 del APK</dt><dd><code>${escape(report.sha256)}</code></dd></dl><p>El resultado corresponde a este archivo y esta fecha. No garantiza la ausencia de amenazas ni sustituye Play Protect. Un aviso de aplicación desconocida y una detección de software dañino son avisos diferentes.</p><h2>Registro del análisis</h2><pre>${escape(report.log || report.reason)}</pre></html>`;
}
