import test from 'node:test'
import assert from 'node:assert/strict'
import {renderToStaticMarkup} from 'react-dom/server'
import {formatReply,restoreTurn} from '../app/DirectorText.js'

test('restores saved Director prompts without altering ordinary multiline messages',()=>{
  const answer='brand name is play it'
  const broken=[...answer].join('\n')
  const prefix='Generate one finished image for this brief. Follow only the selected direction.\nSports equipment\n'
  assert.equal(restoreTurn({prompt:prefix+broken+'\nDirection: Bold'}).prompt,prefix+answer+'\nDirection: Bold')
  assert.equal(restoreTurn({prompt:broken}).prompt,broken)
})

test('renders bold labels and inline colors for stored or new replies',()=>{
  const {content,colors}=formatReply('**Color**: Green #4CAF50 for the leaf, brown #6D4C41 for the bean, white #FFFFFF background.')
  const html=renderToStaticMarkup(content)
  assert.match(html,/<strong>Color<\/strong>:/)
  assert.deepEqual(colors,['#4CAF50','#6D4C41','#FFFFFF'])
  for(const color of colors)assert.ok(html.includes('background-color:'+color+'"></i>'+color))
  assert.ok(!html.includes('**'))
})

test('keeps exact slogans, cleans labels, and treats HTML as text',()=>{
  const {content,colors}=formatReply('"Palette": **"#abc"** and #ABC. Use "Fresh daily" <script> #12345')
  const html=renderToStaticMarkup(content)
  assert.ok(html.startsWith('<p>Palette:'))
  assert.ok(html.includes('&quot;Fresh daily&quot;'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.deepEqual(colors,['#ABC'])
  assert.equal(html.match(/class="colorCode"/g).length,2)
})

test('renders comparisons with two to four options between paragraphs',()=>{
  for(const options of [['Forest','Clay'],['Forest','Clay','Ink'],['Forest','Clay','Ink','Ochre']]){
    const text=['Two considerations.', '| Direction | '+options.join(' | ')+' |',
      '| :--- | '+options.map(()=>'---').join(' | ')+' |',
      '| **Palette** | '+options.map(()=>'#4CAF50').join(' | ')+' |',
      '| Trade-off | '+options.map(()=>'Less contrast').join(' | ')+' |',
      'Choose Forest.'].join('\n')
    const html=renderToStaticMarkup(formatReply(text).content)
    assert.match(html,/<p>Two considerations\.<\/p><div/)
    assert.equal(html.match(/scope="col"/g).length,options.length+1)
    assert.match(html,/<th scope="row"><strong>Palette<\/strong><\/th>/)
    assert.equal(html.match(/class="colorCode"/g).length,options.length)
    assert.ok(html.endsWith('</table></div><p>Choose Forest.</p>'))
  }
})

test('supports escaped pipes and treats malformed tables and HTML as text',()=>{
  const render=text=>renderToStaticMarkup(formatReply(text).content)
  assert.match(render('Option | Copy\n--- | ---\nA | Bold \\| <script>'),/<td>Bold \| &lt;script&gt;<\/td>/)
  assert.doesNotMatch(render('A | B\n--- | ---\nmissing column'),/<table>/)
})

test('each direction sends only its own design with the shared brief',()=>{
  const text='| Direction | Loop | Patch | Stitch |\n| --- | --- | --- | --- |\n| Visual idea | Circle | Badge | Needle |\n| Palette | Red | Blue | Gold |\n| Trade-off | A | Avoid | B |'
  let sent
  const {content}=formatReply(text,{context:'Logo for Loomline',onGenerate:value=>sent=value})
  assert.equal(renderToStaticMarkup(content).match(/<button/g).length,3)
  function buttons(node){
    if(Array.isArray(node))return node.flatMap(buttons)
    if(!node?.props)return []
    return node.type==='button'?[node]:buttons(node.props.children)
  }
  buttons(content)[1].props.onClick()
  assert.match(sent,/\nDirection: Patch\n/)
  assert.match(sent,/Logo for Loomline[\s\S]*Patch[\s\S]*Badge[\s\S]*Blue/)
  assert.doesNotMatch(sent,/Circle|Needle|Avoid/)
})
