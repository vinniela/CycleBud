// Actual Garage component trees, mocked services and fictional fixture bicycles. Not native-device proof.
const fs=require('node:fs'),path=require('node:path')
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function flatten(s){if(!s)return {};if(Array.isArray(s))return Object.assign({},...s.map(flatten));if(typeof s==='function')return flatten(s({pressed:false}));return s}
function css(s){return Object.entries(flatten(s)).map(([k,v])=>{
 if(k==='paddingHorizontal')return 'padding-left:'+v+'px;padding-right:'+v+'px'
 if(k==='paddingVertical')return 'padding-top:'+v+'px;padding-bottom:'+v+'px'
 if(k==='textAlignVertical')return ''
 return k.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())+':'+(typeof v==='number'&&!['opacity','flex','flexGrow','flexShrink','fontWeight','zIndex'].includes(k)?v+'px':v)
}).join(';')}
function html(t){
 if(t==null||typeof t==='boolean')return ''
 if(typeof t!=='object')return esc(t)
 if(Array.isArray(t))return t.map(html).join('')
 if(typeof t.type==='function')return html(t.type(t.props))
 const p=t.props??{},body=html(p.children)
 if(t.type==null)return body
 if(t.type==='StatusBar')return ''
 if(t.type==='ScrollView')return '<main style="'+css(p.contentContainerStyle)+'">'+body+'</main>'
 if(t.type==='TextInput')return p.multiline?'<textarea aria-label="'+esc(p.accessibilityLabel)+'" style="'+css(p.style)+'">'+esc(p.value??'')+'</textarea>':'<input aria-label="'+esc(p.accessibilityLabel)+'" value="'+esc(p.value??'')+'" placeholder="'+esc(p.placeholder??'')+'" style="'+css(p.style)+'">'
 const tag=t.type==='Text'?'span':t.type==='Pressable'?'button':'div'
 return '<'+tag+' class="'+(tag==='span'?'text':'view')+'" style="'+css(p.style)+'"'+(p.disabled?' disabled':'')+'>'+body+'</'+tag+'>'
}
exports.save=(name,tree)=>{
 const dir=path.resolve(process.env.CYCLEBUD_UI_DIR);fs.mkdirSync(dir,{recursive:true})
 fs.writeFileSync(path.join(dir,name+'.html'),'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cycle Bud '+esc(name)+' — layout preview</title><style>*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;background:#F6F7F2}main,.view{display:flex;flex-direction:column;min-width:0}.view{border:0 solid transparent}.text{display:block;white-space:pre-wrap;overflow-wrap:anywhere}button,input,textarea{font:inherit;min-width:0}button{cursor:pointer}textarea{resize:vertical}button:disabled{opacity:.45}input,textarea{width:100%}main{min-height:100vh}</style></head><body>'+html(tree)+'</body></html>')
}
