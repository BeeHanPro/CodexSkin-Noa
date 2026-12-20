const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
process.chdir(__dirname);
const read=f=>fs.readFileSync(f,'utf8');
const style=read('src/theme.js').trim()+'('+JSON.stringify(read('src/theme.css'))+',"data:image/png;base64,'+fs.readFileSync('assets/background.png').toString('base64')+'");';
new Function(style);
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/预览.html',read('tests/preview.html').replace('<!--STYLE_SCRIPT-->',()=>'<script>'+style+'</script>'));
if(process.argv.includes('--preview'))process.exit();
const test=process.argv.includes('--test');
cp.execFileSync(path.join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),
 ['/nologo','/optimize+','/platform:x64','/codepage:65001','/r:System.Web.Extensions.dll','/r:System.Windows.Forms.dll',
 '/resource:assets\\background.png,photo','/resource:src\\theme.js,js','/resource:src\\theme.css,css',
 ...(test?['/target:exe','/define:TEST','/out:tests\\verify.exe','tests\\Verify.cs']:['/target:winexe','/out:dist\\Codex美化.exe']),
 'src\\PipeSession.cs','src\\Launcher.cs'],{stdio:'inherit'});
