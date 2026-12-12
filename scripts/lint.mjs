// Focused repository architecture lint, using the existing TypeScript parser.
import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const errors=[];
let files=0;
function walk(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  if(entry.isDirectory()){walk(path);continue;}
  if(!/\.tsx?$/.test(path))continue;
  files++;
  const source=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  function report(node,message){
   const pos=source.getLineAndCharacterOfPosition(node.getStart(source));
   errors.push(path+':'+(pos.line+1)+':'+(pos.character+1)+' '+message);
  }
  for(const diagnostic of source.parseDiagnostics)errors.push(path+': '+ts.flattenDiagnosticMessageText(diagnostic.messageText,' '));
  function visit(node){
   if(ts.isDebuggerStatement(node))report(node,'Do not commit debugger statements');
   if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='eval')report(node,'Do not use eval');
   if(path.startsWith('src/domain/')){
    if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier)&&/^(react(?:-dom)?(?:\/|$))|(?:^|\/)(features|state|services|components|app)(?:\/|$)/.test(node.moduleSpecifier.text))report(node,'Domain must not import UI, state or services');
    if(ts.isIdentifier(node)&&['window','document','localStorage','sessionStorage'].includes(node.text))report(node,'Domain must not access browser globals');
   }
   if(path.startsWith('src/')&&!path.startsWith('src/services/storage/')&&ts.isPropertyAccessExpression(node)&&node.name.text==='localStorage')report(node,'Use the storage service instead of direct LocalStorage access');
   ts.forEachChild(node,visit);
  }
  visit(source);
 }
}
walk('src');walk('tests');
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('Repository lint passed: '+files+' TypeScript files');
