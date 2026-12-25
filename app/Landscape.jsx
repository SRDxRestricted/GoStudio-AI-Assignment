import {memo, useId} from 'react'

export const scenes = [
  ['Still waters', 'A sailboat beneath a vermilion sun, layers of teal mountains and pine trees, vintage coastal print'],
  ['Blue hour', 'A moonlit alpine lake with jagged indigo peaks and a tiny sailboat, silver reflections, grainy screen print'],
  ['Desert light', 'Two tiny hikers crossing windswept terracotta dunes beneath a pale sun, layered cut-paper illustration']
]

const palettes = [
  ['#f4b28d','#ffe7bc','#ff522e','#e49b77','#b78873','#738682','#3c6969','#15474c','#092e33','#83a399','#ffdda1'],
  ['#445a9b','#f9c0b4','#fff4ce','#ab92ae','#857ca2','#636898','#37497b','#1d325e','#101e40','#5f81af','#efcece'],
  ['#8ebeba','#ffe0ad','#fff4c8','#efa771','#e78b55','#cc6038','#a33c2a','#752f2b','#431f24']
]

// Deterministic geometry keeps the server and client artwork identical.
function randomSequence(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647
}
function ridge(points, roughness, seed) {
  const rand = randomSequence(seed)
  function segment(x,y,u,v) {
    if (u-x < 3) return 'L'+u+' '+v
    const mid = Math.floor((x+u)/2)
    const h = Math.round((y+v)/2 + (rand()-.5)*(u-x)**.76*roughness)
    return segment(x,y,mid,h)+segment(mid,h,u,v)
  }
  return 'M0 '+points[0][1]+points.slice(1).map(([x,y],i)=>segment(...points[i],x,y)).join('')+'V1050H0Z'
}

function pines(side,seed) {
  const rand = randomSequence(seed)
  let d = ''
  for(let i=0;i<100;i++){
    const t = rand()
    const x = Math.round(side ? 900-t*250 : t*370)
    const y = Math.round(side ? 770+t*175 : 694+t*205)
    const height = Math.round((1-t)*190*rand()+15)
    d += 'M'+x+' '+(y-height)
    for (const sign of [1,-1]){
      for(let j=1;j<=12;j++){
        const k = sign===1 ? j : 13-j
        const w = Math.round(sign*k*height*(.006+rand()*.007))
        d+='L'+(x+w)+' '+Math.round(y-height+k*height/12)+'l'+Math.round(-w*.6)+' -5'
      }
      if(sign===1) d+='L'+x+' '+y
    }
    d+='Z'
  }
  return d
}

const forest = pines(0,23)+pines(1,57)
const birds = [[298,315,1],[364,297,.65],[327,263,.46],[416,322,.38],[254,347,.56]]
const ripple = randomSequence(933)
const waves = Array.from({length:340},(_,i)=>{
  const y = Math.round(600+ripple()*341)
  const x = Math.round(i%2 ? 530+(ripple()-.5)*(100+(y-600)*.87) : ripple()*900)
  return [x,y,Math.round(6+ripple()*58)]
})

export default memo(function Landscape({index=0}) {
  const id = useId().replaceAll(':','')
  const [sky,haze,sun,a,b,c,d,e,f,water,light] = palettes[index]
  const desert = index===2
  const alpine = index===1
  return <svg className="landscape" aria-hidden="true" viewBox="0 0 900 1050" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id={id+'sky'} x2="0" y2="1">
        <stop stopColor={sky}/><stop offset=".53" stopColor={haze}/>
      </linearGradient>
      <linearGradient id={id+'lake'} x2="0" y2="1">
        <stop stopColor={light}/><stop offset=".32" stopColor={water}/><stop offset="1" stopColor={e}/>
      </linearGradient>
      <filter id={id+'grain'}><feTurbulence baseFrequency=".54" numOctaves="3" stitchTiles="stitch"/></filter>
    </defs>
    <path fill={'url(#'+id+'sky)'} d="M0 0H900V1050H0Z"/>
    <circle cx={alpine?410:550} cy="353" r={alpine?85:146} fill={sun}/>
    <g fill={haze} opacity=".48">
      <path d="M0 240L105 234L172 237L323 246H0ZM900 291L790 292L751 299L719 296L626 304H900Z"/>
      <path d="M0 402L211 384L347 390L564 398L235 396L0 410M900 339L765 341L717 345H900Z"/>
    </g>
    {birds.map(([x,y,s])=><path key={x} transform={'translate('+x+' '+y+') scale('+s+')'} fill={f}
      d="M-24 -11Q-6 -9 0 0Q8 -9 24 -6Q11 -5 0 6Q-8 -5 -24 -11"/>)}
    {desert ? <>
      <path fill={a} d="M0 426Q120 402 361 495T900 425V1050H0Z"/>
      <path fill={b} d="M0 596Q276 604 580 470Q683 420 900 499V1050H0Z"/>
      <path fill={c} d="M0 507Q128 436 389 548T900 590V1050H0Z"/>
      <path fill={d} d="M0 507Q122 474 229 577T619 725H0Z"/>
      <path fill={b} d="M0 772Q319 731 598 577Q719 506 900 545V1050H0Z"/>
      <path fill={e} d="M900 545Q698 501 614 646T0 902V1050H900Z"/>
      <path fill={f} d="M0 712Q250 641 513 812T900 896V1050H0Z"/>
      {[470,504].map((x,i)=><g key={x} transform={'translate('+x+' '+(645-i*17)+')'} fill={f}>
        <circle cy="-31" r="4"/><path d="M-4 -27H4L8 -9H5L7 1H4L0 -9L-5 3H-8L-5 -9H-8Z"/></g>)}
    </> : <>
      <path fill={a} d={ridge([[0,345],[175,410],[317,378],[526,479],[744,380],[900,337]],.72,97)}/>
      <path fill={b} d={ridge([[0,363],[198,478],[315,489],[alpine?545:617,alpine?217:412],[738,468],[900,312]],1.1,286)}/>
      <path fill={c} d={ridge([[0,278],[197,415],[361,474],[571,561],[722,448],[900,417]],.74,36)}/>
      <path fill={d} d={ridge([[0,346],[177,499],[315,531],[438,593],[629,558],[900,373]],.88,102)}/>
      <path fill={'url(#'+id+'lake)'} d="M0 588H900V1050H0Z"/>
      {waves.map(([x,y,w],i)=><path key={i} d={'M'+x+' '+y+'l'+w+' 1h-'+w+'Z'} fill={i%2?light:d} opacity={i%2?.9:.45}/>)}
      <path fill={e} d={ridge([[0,425],[113,532],[225,573],[355,625],[390,637]],.65,58).split('V')[0]+'H0Z'}/>
      <path fill={e} d="M900 466L754 563L613 601H900ZM900 585L767 642L628 663H900Z"/>
      <g transform="translate(474 720)">
        <path fill={f} d="M-31 0H35L23 10H-20ZM0 0V-91H2V0Z"/>
        <path fill="#fff2d8" d="M-3 -86V-5H-32Q-11 -37 -3 -86M5 -68L30 -5H5Z"/>
        <path fill={f} opacity=".44" d="M-22 15H26L-7 18L19 20L-14 22Z"/>
      </g>
      <path fill={f} d="M0 639L378 883L598 995L900 730V1050H0Z"/>
      <path fill={f} d={forest}/>
    </>}
    <path filter={'url(#'+id+'grain)'} opacity=".26" style={{mixBlendMode:'multiply'}} d="M0 0H900V1050H0Z"/>
  </svg>
})
