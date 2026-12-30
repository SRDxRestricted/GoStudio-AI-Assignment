// Used when the model cannot supply a usable question. Never assume image contents.
export function fallbackQuestion(prompt,editing=false){
  const clean=prompt.trim().replace(/\s+/g,' ')
  const subject=clean.length>76?clean.slice(0,73).trimEnd()+'...':clean
  const question=(text,options)=>[{text,options}]
  if(editing)return question('For “'+subject+'”, how closely should the edit match the original?',[
    'Make the smallest change that meets the brief',
    'Emphasize the requested change while preserving everything else'])
  if(/\b(poster|ad|advertisement|flyer|banner|cover)\b/i.test(clean))
    return question('For “'+subject+'”, how should the layout handle copy?',[
      'Leave space above the subject for a headline','Keep the artwork full bleed','Reserve a side column for copy'])
  if(/\b(portrait|headshot|selfie)\b/i.test(clean))
    return question('How should the background support “'+subject+'”?',[
      'Keep background details soft','Show the surroundings clearly','Use a plain studio backdrop'])
  if(/\b(lake|mountain|landscape|forest|beach|sunset|skyline)\b/i.test(clean))
    return question('What should draw the eye into “'+subject+'”?',[
      'Emphasize foreground texture','Lead the eye toward the horizon','Use atmospheric depth'])
  return question('How should the composition frame “'+subject+'”?',[
    'Stay close to the main subject','Show more of the surrounding scene','Keep the framing as described'])
}
