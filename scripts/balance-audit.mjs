// Compiles a deliberately small, typed audit entry point with the repo's existing
// TypeScript dependency. No new packages, runtime hooks, or browser required.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root=fileURLToPath(new URL('..',import.meta.url));
const entry='tests/e2e/helpers/dev20Balance';
const outDir=mkdtempSync(join(tmpdir(),'apocalypse-mart-balance-'));
try {
 const program=ts.createProgram([resolve(root,entry+'.ts')],{
  rootDir:root,outDir,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,
  strict:true,noUncheckedIndexedAccess:true,noEmitOnError:true,skipLibCheck:true,
 });
 const diagnostics=[...ts.getPreEmitDiagnostics(program)];
 if(diagnostics.length){
  for(const d of diagnostics)console.error(ts.flattenDiagnosticMessageText(d.messageText,'\n'));
  process.exitCode=1;
 } else if(program.emit().emitSkipped){
  process.exitCode=1;
 } else {
  const {auditBalance,balanceCsv}=createRequire(import.meta.url)(join(outDir,entry+'.js'));
  const begin=performance.now();
  const report=auditBalance(process.argv.includes('--tactical'));
  console.error('DEV-20 audit wall clock: '+Math.round(performance.now()-begin)+' ms (host-dependent).');
  process.stdout.write(process.argv.includes('--csv')?balanceCsv(report):JSON.stringify(report,null,2)+'\n');
 }
} finally {
 rmSync(outDir,{force:true,recursive:true});
}
