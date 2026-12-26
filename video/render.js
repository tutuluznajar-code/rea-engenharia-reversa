// node render.js sheet <dir>            stills to review
// node render.js video <out.mp4> <dir>  silent video, rendered in 4 parallel parts
const {chromium}=require('playwright'),{spawn,execFileSync}=require('child_process'),path=require('path'),fs=require('fs');
const FPS=30,[mode,out,tmp]=process.argv.slice(2);
(async()=>{
 const b=await chromium.launch(),open=async()=>{const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>{throw e});
  await p.goto('file://'+path.join(__dirname,'video.html'));await p.evaluate(()=>document.fonts.load('800 50px Archivo').then(()=>document.fonts.ready));return p};
 const p=await open(),info=await p.evaluate(()=>({total:TOTAL,secs:SECS,cuts:CUTS}));console.log(JSON.stringify(info));
 if(mode==='sheet'){fs.mkdirSync(out,{recursive:true});const ends=[...info.cuts.slice(1),info.total];
  for(let i=0;i<ends.length;i++){await p.evaluate(t=>seek(t),ends[i]-.35);await p.screenshot({path:`${out}/${String(i).padStart(2,'0')}.jpg`,type:'jpeg'})}}
 if(mode==='video'){const n=Math.round(info.total*FPS),W=4,parts=[];
  await Promise.all([...Array(W).keys()].map(async w=>{const pg=await open(),f=`${tmp}/part${w}.mp4`;parts[w]=f;
   const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',FPS,'-c:v','mjpeg','-i','-','-c:v','libx264','-crf','17','-preset','fast','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',f],{stdio:['pipe','inherit','inherit']});
   const done=new Promise((r,j)=>ff.on('close',c=>c?j(new Error('ffmpeg '+c)):r()));
   for(let i=Math.floor(n*w/W);i<Math.floor(n*(w+1)/W);i++){await pg.evaluate(t=>seek(t),i/FPS);
    if(!ff.stdin.write(await pg.screenshot({type:'jpeg',quality:95})))await new Promise(r=>ff.stdin.once('drain',r))}
   ff.stdin.end();await done}));
  fs.writeFileSync(`${tmp}/list.txt`,parts.map(f=>`file '${f}'`).join('\n'));
  execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',`${tmp}/list.txt`,'-c','copy',out])}
 await b.close()})().catch(e=>{console.error(e);process.exit(1)});
