/* Modelo numérico adaptado de EMHA Simulador Planta V1.5. */
"use strict";
const N=32;
const S=[],D=[];
for(let i=0;i<N;i++){S.push(1000/Math.pow(Math.SQRT2,i));D.push(S[i]/Math.pow(2,0.25));}
const TARGET=19.05;
const zeros=()=>new Array(N).fill(0);
const sum=a=>a.reduce((x,y)=>x+y,0);

/* ---- parámetros ---- */
const CFG=[
 {crit:true,title:"Variables operacionales",items:[
 {id:"feed",label:"Alimentación fresca",unit:"t/h",min:0,max:30,step:0.1,def:3,dec:2,free:true},
 {id:"apA",label:"Abertura harnero inicial",unit:"mm",min:0.01,max:150,step:0.1,def:50.8,dec:2,free:true},
 {id:"css1",label:"CSS primario",unit:"mm",min:0.01,max:150,step:0.1,def:50.8,dec:2,free:true},
 {id:"css2",label:"CSS secundario",unit:"mm",min:0.01,max:100,step:0.1,def:15,dec:2,free:true}]},
 {title:"Alimentación y mineral",items:[
  {id:"F80",label:"F80 de la alimentación fresca",unit:"mm",min:1,max:900,step:1,def:150,dec:0,free:true},
  {id:"nu",label:"Uniformidad de la granulometría (n)",unit:"",min:0.6,max:1.5,step:0.05,def:0.9,dec:2},
  {id:"Wi1",label:"Work Index Bond (Wi) · chancado 1",unit:"kWh/t",min:6,max:22,step:0.5,def:13,dec:1},
  {id:"Wi2",label:"Work Index Bond (Wi) · chancado 2",unit:"kWh/t",min:6,max:22,step:0.5,def:13,dec:1}
 ]},
 {title:"Quebrantamiento (modelo Whiten)",items:[
  {id:"k1f",label:"K1 / CSS (tamaño sin quiebre)",unit:"",min:0.3,max:0.9,step:0.05,def:0.5,dec:2},
  {id:"k2f",label:"K2 / CSS (siempre quebrado)",unit:"",min:1.0,max:2.5,step:0.05,def:1.6,dec:2},
  {id:"b1",label:"Finura del producto, chancador 1 (b)",unit:"",min:0.2,max:1.0,step:0.05,def:0.55,dec:2},
  {id:"b2",label:"Finura del producto, chancador 2 (b)",unit:"",min:0.2,max:1.0,step:0.05,def:0.45,dec:2}
 ]},
 {title:"Harnero (eficiencia de clasificación)",items:[
  {id:"fac",label:"d50 / abertura",unit:"",min:0.6,max:1.1,step:0.01,def:0.85,dec:2},
  {id:"al",label:"Nitidez de la partición (α)",unit:"",min:2,max:10,step:0.5,def:5,dec:1},
  {id:"bf",label:"Finos mal clasificados al sobretamaño",unit:"%",min:0,max:20,step:1,def:6,dec:0}
 ]},
 {title:"Capacidades y potencias referenciales",items:[
 {id:"cap1",label:"Capacidad nominal CH1",unit:"t/h",min:0.01,max:50,step:0.1,def:5,dec:2,free:true},
 {id:"capSec",label:"Capacidad nominal CH2",unit:"t/h",min:0.01,max:50,step:0.1,def:5,dec:2,free:true},
 {id:"pw1",label:"Potencia instalada CH1",unit:"kW",min:0.01,max:100,step:0.1,def:15,dec:2,free:true},
 {id:"pw2",label:"Potencia instalada CH2",unit:"kW",min:0.01,max:100,step:0.1,def:15,dec:2,free:true}]}];

/* ---- modelo ---- */
function feedDist(F80,n){
  const d63=F80/Math.pow(Math.log(5),1/n);
  const F=x=>1-Math.exp(-Math.pow(x/d63,n));
  const Fm=F(1000),p=[];
  for(let i=0;i<N;i++)p.push(F(S[i])/Fm);
  p.push(0);
  const m=[];for(let i=0;i<N;i++)m.push(p[i]-p[i+1]);
  m[0]+=1-p[0];return m;
}
const BMc={};
function Bmat(b){
  const key=b.toFixed(3);if(BMc[key])return BMc[key];
  const Bc=(x,y)=>{x=Math.min(x,y);return (1-Math.exp(-(x/y)/b))/(1-Math.exp(-1/b));};
  const M=[];for(let j=0;j<N;j++)M.push(zeros());
  for(let i=0;i<N;i++){
    for(let j=i;j<N;j++){
      const up=Bc(S[j],D[i]);
      const lo=(j<N-1)?Bc(S[j+1],D[i]):0;
      M[j][i]=up-lo;
    }
  }
  BMc[key]=M;return M;
}
function Cfun(sz,css,P){
  const K1=P.k1f*css,K2=Math.max(P.k2f,P.k1f+0.1)*css;
  if(sz>=K2)return 1;if(sz<=K1)return 0;
  const t=(K2-sz)/(K2-K1);return 1-t*t;
}
function crush(m,css,b,P){
  const M=Bmat(b),C=D.map(d=>Cfun(d,css,P)),x=zeros();
  for(let j=0;j<N;j++){
    let acc=0;
    for(let i=0;i<j;i++)acc+=M[j][i]*C[i]*x[i];
    x[j]=(m[j]+acc)/(1-M[j][j]*C[j]);
  }
  return x.map((v,j)=>(1-C[j])*v);
}
function Efun(sz,ap,P){
  const bf=P.bf/100;
  return bf+(1-bf)/(1+Math.pow(P.fac*ap/sz,P.al));
}
function screen(m,ap,P){
  const ov=zeros(),un=zeros();
  for(let i=0;i<N;i++){const E=Efun(D[i],ap,P);ov[i]=m[i]*E;un[i]=m[i]*(1-E);}
  return [ov,un];
}
function passArr(m){
  const t=sum(m),p=zeros();if(t<=1e-9)return null;
  let acc=0;for(let i=N-1;i>=0;i--){acc+=m[i];p[i]=acc/t;}return p;
}
function sizeAt(m,q){
  const p=passArr(m);if(!p)return null;
  if(q<=p[N-1])return S[N-1];
  for(let i=0;i<N-1;i++){
    if(p[i]>=q&&q>p[i+1]){
      if(p[i+1]<=0||p[i]<=p[i+1])return S[i];
      const t=(Math.log(q)-Math.log(p[i+1]))/(Math.log(p[i])-Math.log(p[i+1]));
      return Math.exp(Math.log(S[i+1])+t*(Math.log(S[i])-Math.log(S[i+1])));
    }
  }
  return S[0];
}
function passAt(m,x){
  const p=passArr(m);if(!p)return null;
  for(let i=0;i<N-1;i++){
    if(S[i]>=x&&x>S[i+1]){
      if(p[i+1]<=0)return p[i+1];
      const t=(Math.log(x)-Math.log(S[i+1]))/(Math.log(S[i])-Math.log(S[i+1]));
      return Math.exp(Math.log(p[i+1])+t*(Math.log(p[i])-Math.log(p[i+1])));
    }
  }
  return x>=S[0]?1:p[N-1];
}
/* Work Index de Bond: energía específica, dureza -> finura del producto y capacidad */
const WI_REF=13;      /* Wi de referencia (kWh/t) para el que se definen b y capacidades base */
const WI_B_EXP=0.30;  /* exponente: Wi alto -> fragmentos más gruesos (b mayor) */
const WI_CAP_EXP=0.50;/* exponente: Wi alto -> menor capacidad mecánica */
function bEff(i,P){return Math.min(1.3,P["b"+i]*Math.pow(P["Wi"+i]/WI_REF,WI_B_EXP));}
function bondW(F80,P80,Wi){
  if(!F80||!P80||P80>=F80)return 0;
  return 10*Wi*(1/Math.sqrt(P80*1000)-1/Math.sqrt(F80*1000));
}


const parametros = Object.fromEntries(CFG.flatMap(group => group.items.map(item => [item.id, item])));
const valoresIniciales = Object.fromEntries(Object.values(parametros).map(item => [item.id, item.def]));

function simularPlanta(P) {
  const alimentacion = feedDist(P.F80, P.nu).map(fraccion => fraccion * P.feed);
  const [gruesos, finos] = screen(alimentacion, P.apA, P);
  const primario = crush(gruesos, P.css1, bEff(1, P), P);
  const secundario = crush(finos, P.css2, bEff(2, P), P);
  const producto = primario.map((masa, indice) => masa + secundario[indice]);
  return { alimentacion, gruesos, finos, primario, secundario, producto };
}
